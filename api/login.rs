//! POST /api/login   body: { "nama": "SADAM", "pin": "1234" }
//! Header wajib: x-app-key. Mencocokkan nama + PIN dengan tab Petugas,
//! lalu mengembalikan token sesi (berlaku 30 hari) untuk mengirim data.

use serde::Deserialize;
use serde_json::{Value, json};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(login(req).await)
}

#[derive(Deserialize)]
struct LoginBody {
    nama: String,
    pin: String,
}

async fn login(req: Request) -> AppResult<Value> {
    require_method(&req, "POST")?;
    let cfg = Config::load()?;
    require_app_key(&req, &cfg.access_key)?; // cek kunci dulu sebelum menghubungi Google
    let sheets = Sheets::connect(cfg).await?;
    let body: LoginBody = read_json(req).await?;
    let nama = body.nama.trim();
    let pin = body.pin.trim();
    if nama.is_empty() || pin.is_empty() {
        return Err(AppError::bad_request("Nama dan PIN wajib diisi."));
    }

    // FORMATTED_VALUE supaya PIN seperti "0123" tidak berubah jadi 123.
    let data = sheets.batch_get(&["Petugas!A2:C"], "FORMATTED_VALUE").await?;
    let found = data[0].iter().find(|r| {
        cell_str(r.first()).eq_ignore_ascii_case(nama)
            && cell_str(r.get(1)) == pin
            && !matches!(cell_str(r.get(2)).to_uppercase().as_str(), "TIDAK" | "NONAKTIF" | "NO" | "FALSE")
    });
    let Some(row) = found else {
        return Err(AppError::unauthorized("Nama atau PIN salah."));
    };
    let nama_resmi = cell_str(row.first());
    let token = issue_session(&sheets.cfg.access_key, &nama_resmi)?;
    Ok(json!({ "ok": true, "token": token, "nama": nama_resmi }))
}
