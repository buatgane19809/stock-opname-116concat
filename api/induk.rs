//! Data Induk: barang, petugas, pemasok. Tidak ada hapus, hanya Aktif = TIDAK.
//!
//! GET  /api/induk?jenis=barang|petugas|pemasok   -> semua baris (termasuk nonaktif). PIN tidak pernah dikirim.
//! POST /api/induk/batch  body: { "jenis": "barang", "data": [ { "sku": "S01", "nama": "...", "aktif": false, "kunciLama": "S01" }, ... ] }
//!      Field yang tidak dikirim = tidak diubah. Kolom Stok_Sistem (rumus) tidak pernah ditulis.
//! Header: Authorization: Bearer <token>

use serde::Deserialize;
use serde_json::{Map, Value, json};
use so_core::induk::{self, Jenis};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(jalan(req).await)
}

#[derive(Deserialize)]
struct Body {
    jenis: String,
    data: Vec<Map<String, Value>>,
}

fn query(req: &Request, k: &str) -> Option<String> {
    req.uri().query()?.split('&').find_map(|p| {
        let (a, b) = p.split_once('=')?;
        (a == k).then(|| b.to_string())
    })
}

async fn jalan(req: Request) -> AppResult<Value> {
    let cfg = Config::load()?;
    require_session(&req, &cfg.access_key)?;
    if req.method().as_str() == "GET" {
        let j = Jenis::dari(&query(&req, "jenis").unwrap_or_default())?;
        let sheets = Sheets::connect(cfg).await?;
        let range = format!("{}!A2:{}", j.tab(), induk::huruf(j.lebar() - 1));
        let rows = sheets.batch_get(&[&range], "UNFORMATTED_VALUE").await?.remove(0);
        let data: Vec<Value> = rows
            .iter()
            .filter(|r| !cell_str(r.first()).is_empty() || !cell_str(r.get(1)).is_empty())
            .map(|r| induk::ke_json(j, r))
            .collect();
        return Ok(json!({ "ok": true, "jenis": j.label(), "data": data }));
    }
    require_method(&req, "POST")?;
    let body: Body = read_json(req).await?;
    let j = Jenis::dari(&body.jenis)?;
    if body.data.is_empty() || body.data.len() > 1000 {
        return Err(AppError::bad_request("Tidak ada data untuk disimpan (maksimal 1000 baris sekali kirim)."));
    }
    let sheets = Sheets::connect(cfg).await?;
    let range = format!("{}!A2:{}", j.tab(), induk::huruf(j.lebar() - 1));
    // FORMATTED_VALUE: PIN / SKU berawalan 0 tetap utuh saat dibandingkan.
    let ada = sheets.batch_get(&[&range], "FORMATTED_VALUE").await?.remove(0);
    let r = induk::rencana(j, &ada, &body.data, &sheets.cfg.access_key, false);
    induk::terapkan(&sheets, j, &r).await?;
    Ok(induk::laporan(&r))
}
