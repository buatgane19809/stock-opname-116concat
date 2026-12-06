//! GET /api/dashboard?hari=30
//! Ringkasan untuk halaman Dashboard: KPI, insight otomatis, grafik, monitoring stok,
//! rekap per petugas, performa supplier, jadwal pesan, dan riwayat data (untuk dihapus bila salah input).
//! 1 request batchGet ke Google. Header wajib: x-app-key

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

async fn load(req: Request) -> AppResult<Value> {
    require_method(&req, "GET")?;
    let cfg = Config::load()?;
    require_app_key(&req, &cfg.access_key)?;
    let hari: f64 = req
        .uri()
        .query()
        .unwrap_or("")
        .split('&')
        .find_map(|kv| kv.strip_prefix("hari=")?.parse().ok())
        .unwrap_or(30.0f64)
        .clamp(1.0, 365.0);
    let sheets = Sheets::connect(cfg).await?;
    let (mut out, _) = dashboard::muat(&sheets, hari).await?;
    out["ok"] = json!(true);
    Ok(out)
}
