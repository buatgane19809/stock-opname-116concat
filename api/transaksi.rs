//! POST /api/transaksi/batch  (file: api/transaksi.rs, di-rewrite oleh vercel.json)
//! Mengirim antrean dokumen Barang Masuk / Barang Keluar (Surat Jalan) / Order Gudang (Surat Permintaan)
//! sekaligus. Maksimal 1 append per tab (paling banyak 3 write) + 1 read untuk cek dobel.
//!
//! Header: Authorization: Bearer <token>
//! Body: { "docs": [ { id, jenis: "MASUK"|"KELUAR"|"ORDER", noDok, tanggal, pihak, keterangan,
//!                     timestamp, tujuan?, refNo?, items: [ { sku, nama, satuan, qty, catatan } ] } ] }

use serde::Deserialize;
use serde_json::{Value, json};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(save(req).await)
}

#[derive(Deserialize)]
struct Item {
    #[serde(default)]
    sku: String,
    nama: String,
    #[serde(default)]
    satuan: String,
    qty: f64,
    #[serde(default)]
    catatan: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Doc {
    id: String,
    jenis: String,
    no_dok: String,
    tanggal: String,
    timestamp: String,
    #[serde(default)]
    pihak: String,
    #[serde(default)]
    keterangan: String,
    /// Barang keluar: DIJUAL | DIPAKAI | RETUR | RUSAK | TRANSFER | LAINNYA
    #[serde(default)]
    tujuan: String,
    /// Terima barang: No. Surat Permintaan acuan
    #[serde(default)]
    ref_no: Option<String>,
    items: Vec<Item>,
}

#[derive(Deserialize)]
struct Body {
    docs: Vec<Doc>,
}

// Urutan tab sama dengan urutan JENIS
const JENIS: [(&str, &str); 3] = [
    ("MASUK", "Barang_Masuk"),
    ("KELUAR", "Barang_Keluar"),
    ("ORDER", "Order_Gudang"),
];

async fn save(req: Request) -> AppResult<Value> {
    require_method(&req, "POST")?;
    let cfg = Config::load()?;
    let petugas = require_session(&req, &cfg.access_key)?;
    let body: Body = read_json(req).await?;
    if body.docs.is_empty() {
        return Ok(json!({ "ok": true, "saved": 0, "skipped": 0 }));
    }
    let total: usize = body.docs.iter().map(|d| d.items.len()).sum();
    if total > 1000 {
        return Err(AppError::bad_request("Maksimal 1000 baris per kirim."));
    }

    // Tab yang dipakai di kiriman ini
    let mut idx_used = Vec::new();
    for d in &body.docs {
        let Some(i) = JENIS.iter().position(|(j, _)| j.eq_ignore_ascii_case(d.jenis.trim())) else {
            return Err(AppError::bad_request(format!("Jenis dokumen tidak dikenal: {}", d.jenis)));
        };
        if !idx_used.contains(&i) {
            idx_used.push(i);
        }
    }

    let sheets = Sheets::connect(cfg).await?;
    // Kolom: Timestamp | Tanggal | No_Dokumen | Petugas | SKU | Nama_Barang | Satuan | Qty | Pihak | Keterangan | Catatan_Item | ID_Entri | Tujuan_Ref
    // Tujuan_Ref = tujuan barang keluar (DIJUAL/DIPAKAI/RETUR/...) atau No. Surat Permintaan acuan untuk barang masuk.
    let ranges: Vec<String> = idx_used.iter().map(|&i| format!("{}!L2:L", JENIS[i].1)).collect();
    let range_refs: Vec<&str> = ranges.iter().map(|s| s.as_str()).collect();
    let id_data = sheets.batch_get(&range_refs, "UNFORMATTED_VALUE").await?;

    let mut saved = 0;
    let mut skipped = 0;
    for (k, &i) in idx_used.iter().enumerate() {
        let (jenis, tab) = JENIS[i];
        let existing = existing_ids(&id_data[k]);
        let mut rows = Vec::new();
        for d in body.docs.iter().filter(|d| d.jenis.trim().eq_ignore_ascii_case(jenis)) {
            for (n, it) in d.items.iter().enumerate() {
                if it.nama.trim().is_empty() {
                    return Err(AppError::bad_request("Ada item tanpa nama barang."));
                }
                let id = format!("{}-{}", d.id.trim(), n + 1);
                if existing.contains(&id) {
                    skipped += 1;
                    continue;
                }
                rows.push(vec![
                    datetime_cell(&d.timestamp),
                    datetime_cell(&d.tanggal),
                    txt(&d.no_dok),
                    txt(&petugas),
                    txt(&it.sku),
                    txt(&it.nama),
                    txt(&it.satuan),
                    num(it.qty),
                    txt(&d.pihak),
                    txt(&d.keterangan),
                    txt(&it.catatan),
                    txt(&id),
                    txt(if jenis == "KELUAR" { d.tujuan.trim() } else { d.ref_no.as_deref().unwrap_or("").trim() }),
                ]);
            }
        }
        saved += sheets.append(tab, rows).await?;
    }
    Ok(json!({ "ok": true, "saved": saved, "skipped": skipped }))
}
