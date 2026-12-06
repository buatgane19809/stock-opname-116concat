//! GET /api/master
//! Mengambil seluruh Master_Barang + daftar nama Petugas + Pengaturan + Supplier dalam 1 request ke Google
//! (values:batchGet). Frontend menyimpannya ke IndexedDB supaya scan barcode bisa offline.
//! Header wajib: x-app-key: <APP_ACCESS_KEY>

use serde_json::{Value, json};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(load(req).await)
}

fn is_active(v: Option<&Value>) -> bool {
    let s = cell_str(v).to_uppercase();
    !matches!(s.as_str(), "TIDAK" | "NONAKTIF" | "NON AKTIF" | "NO" | "N" | "FALSE" | "0")
}

/// Kolom I..L: Satuan_2 | Isi_Satuan_2 | Satuan_3 | Isi_Satuan_3
fn konversi(r: &[Value]) -> Vec<Value> {
    [(8, 9), (10, 11)]
        .iter()
        .filter_map(|&(a, b)| {
            let satuan = cell_str(r.get(a));
            let isi = cell_num(r.get(b))?;
            (!satuan.is_empty() && isi > 0.0).then(|| json!({ "satuan": satuan, "isi": isi }))
        })
        .collect()
}

async fn load(req: Request) -> AppResult<Value> {
    require_method(&req, "GET")?;
    let cfg = Config::load()?;
    require_app_key(&req, &cfg.access_key)?; // cek kunci dulu sebelum menghubungi Google
    let sheets = Sheets::connect(cfg).await?;

    let data = sheets
        .batch_get(
            &["Master_Barang!A2:L", "Petugas!A2:C", "Pengaturan!A2:B", "Supplier!A2:D"],
            "UNFORMATTED_VALUE",
        )
        .await?;

    // Master_Barang: SKU | Nama_Barang | Satuan | Stok_Sistem | Kategori | Stok_Awal | Batas_Min | Aktif
    //               | Satuan_2 | Isi_Satuan_2 | Satuan_3 | Isi_Satuan_3   (mis. botol | 2000 -> 1 botol = 2000 gr)
    let mut items = Vec::new();
    for r in &data[0] {
        let sku = cell_str(r.first());
        let nama = cell_str(r.get(1));
        if nama.is_empty() && sku.is_empty() {
            continue;
        }
        if !is_active(r.get(7)) {
            continue;
        }
        items.push(json!({
            "sku": sku,
            "nama": if nama.is_empty() { sku.clone() } else { nama },
            "satuan": cell_str(r.get(2)),
            "stok": cell_num(r.get(3)),
            "kategori": cell_str(r.get(4)),
            "min": cell_num(r.get(6)),
            "konversi": konversi(r),
        }));
    }

    // Petugas: Nama | PIN | Aktif  (PIN TIDAK pernah dikirim ke HP)
    let petugas: Vec<String> = data[1]
        .iter()
        .filter(|r| is_active(r.get(2)))
        .map(|r| cell_str(r.first()))
        .filter(|s| !s.is_empty())
        .collect();

    // Pengaturan: Kunci | Nilai  (untuk kop surat jalan dll.)
    let mut pengaturan = serde_json::Map::new();
    for r in &data[2] {
        let k = cell_str(r.first());
        if !k.is_empty() {
            pengaturan.insert(k, Value::String(cell_str(r.get(1))));
        }
    }

    // Supplier (Pemasok): Nama | No_WA | Keterangan | Aktif  (untuk kirim Surat Permintaan lewat wa.me)
    let supplier: Vec<Value> = data[3]
        .iter()
        .filter(|r| !cell_str(r.first()).is_empty() && is_active(r.get(3)))
        .map(|r| json!({ "nama": cell_str(r.first()), "wa": cell_str(r.get(1)), "ket": cell_str(r.get(2)) }))
        .collect();

    Ok(json!({
        "ok": true,
        "supplier": supplier,
        "items": items,
        "petugas": petugas,
        "pengaturan": pengaturan,
    }))
}
