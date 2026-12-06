//! POST /api/so/batch  (file: api/so_batch.rs, di-rewrite oleh vercel.json)
//! Mengirim seluruh antrean hasil Stock Opname dari HP dalam 1 request,
//! lalu ditulis ke tab Log_SO dengan 1x spreadsheets.values.append (hemat kuota 60 write/menit).
//!
//! Header: Authorization: Bearer <token dari /api/login>
//! Body: { "entries": [ { id, timestamp, sku, nama, satuan, qty, lokasi, stokSistem, catatan } ] }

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
#[serde(rename_all = "camelCase")]
struct Entry {
    id: String,
    timestamp: String,
    #[serde(default)]
    sku: String,
    nama: String,
    #[serde(default)]
    satuan: String,
    qty: f64,
    #[serde(default)]
    lokasi: String,
    #[serde(default)]
    stok_sistem: Option<f64>,
    #[serde(default)]
    catatan: String,
}

#[derive(Deserialize)]
struct Body {
    entries: Vec<Entry>,
}

const MAX_ENTRIES: usize = 1000;

async fn save(req: Request) -> AppResult<Value> {
    require_method(&req, "POST")?;
    let cfg = Config::load()?;
    let petugas = require_session(&req, &cfg.access_key)?;
    let body: Body = read_json(req).await?;
    if body.entries.is_empty() {
        return Ok(json!({ "ok": true, "saved": 0, "skipped": 0 }));
    }
    if body.entries.len() > MAX_ENTRIES {
        return Err(AppError::bad_request(format!("Maksimal {MAX_ENTRIES} item per kirim.")));
    }

    let sheets = Sheets::connect(cfg).await?;
    // Log_SO: Timestamp | Petugas | SKU | Nama_Barang | Qty_Fisik | Lokasi_Rak | Satuan | Stok_Sistem | Selisih | Catatan | ID_Entri
    let ids = sheets.batch_get(&["Log_SO!K2:K"], "UNFORMATTED_VALUE").await?;
    let existing = existing_ids(&ids[0]);

    let mut rows = Vec::new();
    let mut skipped = 0;
    for e in &body.entries {
        if e.id.trim().is_empty() || e.nama.trim().is_empty() {
            return Err(AppError::bad_request("Ada item tanpa ID atau nama barang."));
        }
        if existing.contains(e.id.trim()) {
            skipped += 1; // sudah pernah terkirim
            continue;
        }
        let selisih = e.stok_sistem.map(|s| num(e.qty - s)).unwrap_or(Value::String(String::new()));
        rows.push(vec![
            datetime_cell(&e.timestamp),
            txt(&petugas),
            txt(&e.sku),
            txt(&e.nama),
            num(e.qty),
            txt(&e.lokasi),
            txt(&e.satuan),
            e.stok_sistem.map(num).unwrap_or(Value::String(String::new())),
            selisih,
            txt(&e.catatan),
            txt(&e.id),
        ]);
    }
    let saved = sheets.append("Log_SO", rows).await?;
    Ok(json!({ "ok": true, "saved": saved, "skipped": skipped }))
}
