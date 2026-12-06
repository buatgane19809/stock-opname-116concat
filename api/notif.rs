//! Notifikasi gratis (fungsi ke-12, batas Vercel Hobby).
//!
//! GET  /api/notif?f=status            -> { wa, telegram, pagi } saluran mana yang sudah diatur (butuh login)
//! POST /api/notif?f=wa  { ke, teks }  -> kirim WA otomatis lewat OpenWA (butuh login)
//! POST /api/notif?f=tes { saluran }   -> kirim pesan uji ke Telegram / WA_Ringkasan (butuh login)
//! POST /api/notif?f=ringkasan         -> kirim ringkasan stok sekarang (butuh login)
//! GET  /api/notif?f=pagi              -> ringkasan pagi otomatis dari Vercel Cron (Authorization: Bearer CRON_SECRET)

use serde::Deserialize;
use serde_json::{Value, json};
use so_core::notif::{OpenWa, Telegram, teks_ringkasan};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(jalan(req).await)
}

fn query(req: &Request, k: &str) -> Option<String> {
    req.uri().query()?.split('&').find_map(|p| {
        let (a, b) = p.split_once('=')?;
        (a == k).then(|| b.to_string())
    })
}

#[derive(Deserialize)]
struct BodyWa {
    ke: String,
    teks: String,
}

async fn jalan(req: Request) -> AppResult<Value> {
    let f = query(&req, "f").unwrap_or_default();
    let cfg = Config::load()?;
    if f == "pagi" {
        // Hanya Vercel Cron (atau yang tahu CRON_SECRET) yang boleh memicu.
        let rahasia = std::env::var("CRON_SECRET").unwrap_or_default();
        let auth = header(&req, "authorization").unwrap_or_default();
        if rahasia.trim().is_empty() || auth.trim() != format!("Bearer {}", rahasia.trim()) {
            return Err(AppError::unauthorized("Tidak diizinkan."));
        }
        let sheets = Sheets::connect(cfg).await?;
        return kirim_ringkasan(&sheets, true).await;
    }

    require_session(&req, &cfg.access_key)?;
    match f.as_str() {
        "status" => Ok(json!({
            "ok": true,
            "wa": OpenWa::dari_env().is_some(),
            "telegram": Telegram::dari_env().is_some(),
            "pagi": std::env::var("CRON_SECRET").map(|s| !s.trim().is_empty()).unwrap_or(false),
        })),
        "wa" => {
            require_method(&req, "POST")?;
            let wa = OpenWa::dari_env().ok_or_else(|| AppError::bad_request("WA otomatis belum diatur (OPENWA_URL dan OPENWA_API_KEY di Vercel)."))?;
            let b: BodyWa = read_json(req).await?;
            if b.teks.trim().is_empty() || b.teks.len() > 4000 {
                return Err(AppError::bad_request("Isi pesan kosong atau terlalu panjang."));
            }
            wa.kirim(&b.ke, &b.teks).await?;
            Ok(json!({ "ok": true }))
        }
        "tes" => {
            require_method(&req, "POST")?;
            let b: Value = read_json(req).await.unwrap_or(Value::Null);
            let teks = "✅ Tes dari aplikasi Portal Operasional. Kalau pesan ini sampai, pengaturannya sudah benar.";
            match b.get("saluran").and_then(Value::as_str).unwrap_or("") {
                "telegram" => {
                    Telegram::dari_env().ok_or_else(|| AppError::bad_request("Telegram belum diatur (TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di Vercel)."))?.kirim(teks).await?
                }
                "wa" => {
                    let wa = OpenWa::dari_env().ok_or_else(|| AppError::bad_request("WA otomatis belum diatur (OPENWA_URL dan OPENWA_API_KEY di Vercel)."))?;
                    let sheets = Sheets::connect(cfg).await?;
                    let p = pengaturan_map(&sheets.batch_get(&["Pengaturan!A2:B"], "FORMATTED_VALUE").await?.remove(0));
                    let ke = p.get("WA_Ringkasan").and_then(Value::as_str).unwrap_or("").to_string();
                    if ke.trim().is_empty() {
                        return Err(AppError::bad_request("Isi dulu \"Nomor WA penerima ringkasan\" di Pengaturan, lalu simpan."));
                    }
                    wa.kirim(&ke, teks).await?
                }
                _ => return Err(AppError::bad_request("Pilih saluran: telegram atau wa.")),
            }
            Ok(json!({ "ok": true }))
        }
        "ringkasan" => {
            require_method(&req, "POST")?;
            let sheets = Sheets::connect(cfg).await?;
            kirim_ringkasan(&sheets, false).await
        }
        _ => Err(AppError::bad_request("Fungsi tidak dikenal.")),
    }
}

fn tanggal_hari_ini() -> String {
    const HARI: [&str; 7] = ["Kamis", "Jumat", "Sabtu", "Minggu", "Senin", "Selasa", "Rabu"]; // 1970-01-01 = Kamis
    const BULAN: [&str; 12] = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    let s = restock::now_serial();
    let (y, m, d) = restock::civil_from_serial(s);
    let hari = HARI[((s.floor() as i64 - 25569).rem_euclid(7)) as usize];
    format!("{hari}, {d} {} {y}", BULAN[(m - 1).clamp(0, 11) as usize])
}

async fn kirim_ringkasan(sheets: &Sheets, otomatis: bool) -> AppResult<Value> {
    let (d, p) = dashboard::muat(sheets, 1.0).await?;
    let usaha = p.get("Nama_Usaha").and_then(Value::as_str).unwrap_or("").to_string();
    let link = std::env::var("VERCEL_PROJECT_PRODUCTION_URL").ok().filter(|s| !s.is_empty()).map(|h| format!("https://{h}"));
    let teks = teks_ringkasan(&d, &usaha, &tanggal_hari_ini(), link.as_deref());

    let mut terkirim = Vec::new();
    let mut gagal = Vec::new();
    if let Some(t) = Telegram::dari_env() {
        match t.kirim(&teks).await {
            Ok(()) => terkirim.push("telegram"),
            Err(e) => gagal.push(format!("Telegram: {}", e.message)),
        }
    }
    let ke = p.get("WA_Ringkasan").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if let (Some(wa), false) = (OpenWa::dari_env(), ke.is_empty()) {
        match wa.kirim(&ke, &teks).await {
            Ok(()) => terkirim.push("wa"),
            Err(e) => gagal.push(format!("WA: {}", e.message)),
        }
    }
    if terkirim.is_empty() && !otomatis {
        return Err(AppError::bad_request(if gagal.is_empty() {
            "Belum ada saluran yang diatur. Isi TELEGRAM_… atau OPENWA_… di Vercel (lihat panduan).".to_string()
        } else {
            gagal.join(" · ")
        }));
    }
    Ok(json!({ "ok": true, "terkirim": terkirim, "gagal": gagal, "teks": teks }))
}
