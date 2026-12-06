//! GET /api/restock
//! Saran kapan & berapa banyak barang perlu dipesan lagi, dihitung dari
//! Master_Barang + Log_SO + Barang_Masuk + Barang_Keluar (1 request batchGet ke Google).
//! Pengaturan opsional: Lead_Time_Hari (default 2), Stok_Untuk_Hari (default 7).
//! Header wajib: x-app-key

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
    let sheets = Sheets::connect(cfg).await?;
    let data = sheets
        .batch_get(
            &["Master_Barang!A2:L", "Log_SO!A2:E", "Barang_Masuk!A2:H", "Barang_Keluar!A2:H", "Pengaturan!A2:B"],
            "UNFORMATTED_VALUE",
        )
        .await?;

    let setting = |key: &str, def: f64| -> f64 {
        data[4]
            .iter()
            .find(|r| cell_str(r.first()).eq_ignore_ascii_case(key))
            .and_then(|r| cell_num(r.get(1)))
            .filter(|v| *v >= 0.0)
            .unwrap_or(def)
    };
    let lead = setting("Lead_Time_Hari", 2.0);
    let hari = setting("Stok_Untuk_Hari", 7.0);

    let items = restock::compute(&data[0], &data[1], &data[2], &data[3], lead, hari, restock::now_serial());
    Ok(json!({ "ok": true, "items": items, "leadTime": lead, "hariStok": hari }))
}
