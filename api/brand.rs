//! GET /api/manifest  -> manifest aplikasi (nama, warna, ikon) dari tab Pengaturan
//! GET /api/logo      -> gambar logo dari Pengaturan!Logo (kalau kosong: /logo.png bawaan)
//! Tidak butuh kunci: isinya hanya nama, warna & logo (dipakai HP saat "Tambahkan ke layar utama").
//! Di-cache CDN Vercel 5 menit supaya tidak membebani Google.

use base64::Engine;
use serde_json::{Value, json};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

const CACHE: &str = "public, max-age=300, s-maxage=300, stale-while-revalidate=86400";

async fn settings() -> Option<serde_json::Map<String, Value>> {
    let cfg = Config::load().ok()?;
    let sheets = Sheets::connect(cfg).await.ok()?;
    let rows = sheets.batch_get(&["Pengaturan!A2:B"], "FORMATTED_VALUE").await.ok()?;
    Some(pengaturan_map(&rows[0]))
}

fn get<'a>(m: &'a Option<serde_json::Map<String, Value>>, k: &str) -> &'a str {
    m.as_ref().and_then(|m| m.get(k)).and_then(|v| v.as_str()).map(str::trim).unwrap_or("")
}

fn valid_color(c: &str) -> bool {
    c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit())
}

/// "data:image/png;base64,AAAA" -> (mime, bytes)
fn decode_logo(s: &str) -> Option<(String, Vec<u8>)> {
    let rest = s.strip_prefix("data:")?;
    let (meta, data) = rest.split_once(',')?;
    let mime = meta.strip_suffix(";base64")?;
    if !mime.starts_with("image/") {
        return None;
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.trim()).ok()?;
    Some((mime.to_string(), bytes))
}

async fn handler(req: Request) -> Result<Resp, Error> {
    let q = req.uri().query().unwrap_or("").to_string();
    let m = settings().await;

    if q.contains("f=logo") {
        if let Some((mime, bytes)) = decode_logo(get(&m, "Logo")) {
            return raw_response(200, &mime, CACHE, bytes);
        }
        return Ok(vercel_runtime::Response::builder()
            .status(302)
            .header("location", "/logo.png")
            .header("cache-control", "public, max-age=60")
            .body(vercel_runtime::ResponseBody::from(()))?);
    }

    let usaha = get(&m, "Nama_Usaha");
    let outlet = get(&m, "Nama_Outlet");
    let name = match (usaha.is_empty(), outlet.is_empty()) {
        (false, false) => format!("{usaha} - {outlet}"),
        (false, true) => usaha.to_string(),
        _ => "Stock Opname".to_string(),
    };
    let short: String = if usaha.is_empty() { "Stock Opname".into() } else { usaha.chars().take(12).collect() };
    let color = get(&m, "Warna_Tema");
    let color = if valid_color(color) { color } else { "#0A84FF" };
    let logo = get(&m, "Logo");
    let (src, mime) = match decode_logo(logo) {
        // versi = panjang data, supaya HP mengambil ulang saat logo diganti
        Some((mime, _)) => (format!("/api/logo?v={}", logo.len()), mime),
        None => ("/logo.png".to_string(), "image/png".to_string()),
    };
    let manifest = json!({
        "name": name,
        "short_name": short,
        "description": "Portal Operasional: persediaan, stock opname, terima barang & surat permintaan",
        "theme_color": color,
        "background_color": "#ffffff",
        "display": "standalone",
        "orientation": "portrait",
        "start_url": "/",
        "scope": "/",
        "lang": "id",
        "icons": [
            { "src": src, "sizes": "192x192", "type": mime, "purpose": "any" },
            { "src": src, "sizes": "512x512", "type": mime, "purpose": "any" },
            { "src": src, "sizes": "512x512", "type": mime, "purpose": "maskable" }
        ]
    });
    raw_response(200, "application/manifest+json", CACHE, manifest.to_string().into_bytes())
}
