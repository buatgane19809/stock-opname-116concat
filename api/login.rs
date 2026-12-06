//! POST /api/login   body: { "nama": "SADAM", "pin": "1234" }
//! Header wajib: x-app-key. Mencocokkan nama + PIN dengan tab Petugas,
//! lalu mengembalikan token sesi (berlaku 30 hari) untuk mengirim data.
//! PIN disimpan sebagai hash ("h1:..."). PIN lama berupa angka biasa otomatis di-hash saat login pertama.

use serde::Deserialize;
use serde_json::{Value, json};
use so_core::induk;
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
    let kunci = sheets.cfg.access_key.clone();
    let found = data[0].iter().enumerate().find(|(_, r)| {
        let nama_baris = cell_str(r.first());
        nama_baris.eq_ignore_ascii_case(nama)
            && induk::pin_cocok(&cell_str(r.get(1)), &kunci, &nama_baris, pin)
            && induk::aktif(r.get(2))
    });
    let Some((i, row)) = found else {
        return Err(AppError::unauthorized("Nama atau PIN salah."));
    };
    // PIN lama (angka biasa) langsung diganti hash saat login pertama. Kalau gagal, login tetap jalan.
    if !induk::sudah_hash(&cell_str(row.get(1))) {
        let h = induk::hash_pin(&kunci, &cell_str(row.first()), pin);
        let _ = sheets.update_values(vec![(format!("Petugas!B{}", i + 2), vec![vec![Value::String(h)]])]).await;
    }
    let nama_resmi = cell_str(row.first());
    let token = issue_session(&sheets.cfg.access_key, &nama_resmi)?;
    Ok(json!({ "ok": true, "token": token, "nama": nama_resmi }))
}
