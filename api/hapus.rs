//! POST /api/hapus
//! Hapus data yang salah input dan sudah terlanjur masuk Google Sheet.
//! Body: { "jenis": "SO" | "MASUK" | "KELUAR" | "ORDER", "ids": ["..."], "alasan": "salah input" }
//!   - SO: ids = ID_Entri baris Log_SO (kolom K)
//!   - MASUK/KELUAR/ORDER: ids = ID dokumen; semua baris dokumen itu (ID_Entri "<id>-1", "<id>-2", ...) ikut terhapus
//! Setiap penghapusan dicatat di tab Log_Hapus (dibuat otomatis) supaya tetap bisa dilacak.
//! Header: Authorization: Bearer <token>

use serde::Deserialize;
use serde_json::{Value, json};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(hapus(req).await)
}

#[derive(Deserialize)]
struct Body {
    jenis: String,
    ids: Vec<String>,
    #[serde(default)]
    alasan: String,
}

const LOG_TAB: &str = "Log_Hapus";

async fn hapus(req: Request) -> AppResult<Value> {
    require_method(&req, "POST")?;
    let cfg = Config::load()?;
    let petugas = require_session(&req, &cfg.access_key)?;
    let body: Body = read_json(req).await?;
    let ids: Vec<String> = body.ids.iter().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    if ids.is_empty() || ids.len() > 500 {
        return Err(AppError::bad_request("Pilih data yang mau dihapus."));
    }
    let (tab, id_col, whole_doc) = match body.jenis.trim().to_uppercase().as_str() {
        "SO" => ("Log_SO", "K", false),
        "MASUK" => ("Barang_Masuk", "L", true),
        "KELUAR" => ("Barang_Keluar", "L", true),
        "ORDER" => ("Order_Gudang", "L", true),
        j => return Err(AppError::bad_request(format!("Jenis tidak dikenal: {j}"))),
    };

    let sheets = Sheets::connect(cfg).await?;
    let list = sheets.sheet_list().await?;
    let Some(sheet_id) = list.iter().find(|(_, t)| t == tab).map(|(i, _)| *i) else {
        return Err(AppError::bad_request(format!("Tab {tab} tidak ditemukan.")));
    };
    let rows = sheets.batch_get(&[&format!("{tab}!A2:M")], "FORMATTED_VALUE").await?.remove(0);
    let col = (id_col.as_bytes()[0] - b'A') as usize;

    let matches = |entry: &str| -> bool {
        ids.iter().any(|id| {
            if whole_doc {
                entry.strip_prefix(id.as_str()).is_some_and(|rest| rest.starts_with('-') && rest[1..].chars().all(|c| c.is_ascii_digit()))
            } else {
                entry == id
            }
        })
    };

    let mut found: Vec<usize> = Vec::new(); // index baris 0-based di grid (baris 2 = 1)
    let mut log_rows = Vec::new();
    let stamp = {
        let s = restock::now_serial();
        let (y, m, d) = restock::civil_from_serial(s);
        let secs = ((s.fract()) * 86400.0).round() as i64;
        format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}", secs / 3600, (secs / 60) % 60, secs % 60)
    };
    for (i, r) in rows.iter().enumerate() {
        let entry = cell_str(r.get(col));
        if entry.is_empty() || !matches(&entry) {
            continue;
        }
        found.push(i + 1);
        let isi: Vec<String> = r.iter().take(col).map(|c| cell_str(Some(c))).collect();
        log_rows.push(vec![
            datetime_cell(&stamp),
            txt(&petugas),
            txt(tab),
            txt(&entry),
            txt(&body.alasan),
            txt(&isi.join(" | ")),
        ]);
    }
    if found.is_empty() {
        return Ok(json!({ "ok": true, "deleted": 0 }));
    }

    // 1) Catat dulu di Log_Hapus (supaya data tidak pernah hilang tanpa jejak)
    if !list.iter().any(|(_, t)| t == LOG_TAB) {
        sheets.batch_update(vec![json!({ "addSheet": { "properties": { "title": LOG_TAB } } })]).await?;
        sheets
            .append(LOG_TAB, vec![["Waktu_Hapus", "Petugas", "Tab", "ID_Entri", "Alasan", "Isi_Data"].iter().map(|h| Value::String(h.to_string())).collect()])
            .await?;
    }
    sheets.append(LOG_TAB, log_rows).await?;

    // 2) Hapus dari bawah ke atas supaya nomor baris tidak bergeser
    found.sort_unstable_by(|a, b| b.cmp(a));
    let requests: Vec<Value> = found
        .iter()
        .map(|&r| {
            json!({ "deleteDimension": { "range": {
                "sheetId": sheet_id, "dimension": "ROWS", "startIndex": r, "endIndex": r + 1
            } } })
        })
        .collect();
    sheets.batch_update(requests).await?;
    Ok(json!({ "ok": true, "deleted": found.len() }))
}
