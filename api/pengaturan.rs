//! POST /api/pengaturan
//! Simpan isi tab Pengaturan dari halaman Pengaturan di aplikasi (nama usaha, outlet, warna, logo, kop surat, dll).
//! Body: { "values": { "Nama_Usaha": "Toko Saya", "Warna_Tema": "#6F4E37", "Logo": "data:image/png;base64,..." } }
//! Kunci yang sudah ada diperbarui di barisnya, kunci baru ditambahkan di bawah.
//! Header wajib: Authorization: Bearer <token login>

use serde::Deserialize;
use serde_json::{Value, json};
use so_core::*;
use std::collections::BTreeMap;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(save(req).await)
}

#[derive(Deserialize)]
struct Body {
    values: BTreeMap<String, String>,
}

const MAX_CELL: usize = 49_000; // batas Google Sheets 50.000 karakter per sel

async fn save(req: Request) -> AppResult<Value> {
    require_method(&req, "POST")?;
    let cfg = Config::load()?;
    let petugas = require_session(&req, &cfg.access_key)?;
    let body: Body = read_json(req).await?;
    if body.values.is_empty() || body.values.len() > 40 {
        return Err(AppError::bad_request("Tidak ada pengaturan yang dikirim."));
    }
    for (k, v) in &body.values {
        if k.is_empty() || k.len() > 40 || !k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
            return Err(AppError::bad_request(format!("Nama pengaturan tidak valid: {k}")));
        }
        if v.len() > MAX_CELL {
            return Err(AppError::bad_request(format!("{k} terlalu besar. Pakai gambar logo yang lebih kecil.")));
        }
        if k == "Logo" && !(v.is_empty() || v.starts_with("data:image/")) {
            return Err(AppError::bad_request("Logo harus berupa gambar."));
        }
    }

    let sheets = Sheets::connect(cfg).await?;
    let rows = sheets.batch_get(&["Pengaturan!A1:A"], "FORMATTED_VALUE").await?.remove(0);
    let mut data = Vec::new();
    let mut next_row = rows.len().max(1) + 1;
    for (k, v) in &body.values {
        // Teks biasa diberi awalan ' supaya Sheets tidak mengubahnya (mis. "08..." / "#..."); logo disimpan apa adanya.
        let cell = if k == "Logo" || v.is_empty() { Value::String(v.clone()) } else { Value::String(v.trim().to_string()) };
        match rows.iter().position(|r| cell_str(r.first()).eq_ignore_ascii_case(k)) {
            Some(i) => data.push((format!("Pengaturan!B{}", i + 1), vec![vec![cell]])),
            None => {
                data.push((format!("Pengaturan!A{next_row}:B{next_row}"), vec![vec![Value::String(k.clone()), cell]]));
                next_row += 1;
            }
        }
    }
    let n = data.len();
    sheets.update_values(data).await?;
    Ok(json!({ "ok": true, "saved": n, "petugas": petugas }))
}
