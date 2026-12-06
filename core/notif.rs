//! Notifikasi gratis: Telegram (resmi) dan WhatsApp lewat OpenWA (opsional, dipasang sendiri).
//!
//! Semua kunci rahasia diambil dari Environment Variables Vercel (tidak pernah disimpan di Sheet):
//!   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID         -> bot Telegram
//!   OPENWA_URL, OPENWA_API_KEY, OPENWA_SESSION    -> server OpenWA milik sendiri
//!   CRON_SECRET                                   -> pengaman ringkasan pagi otomatis (Vercel Cron)

use serde_json::{Value, json};

use crate::{AppError, AppResult, cell_str, http};

fn env(k: &str) -> Option<String> {
    std::env::var(k).ok().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

pub struct Telegram {
    token: String,
    chat: String,
}
pub struct OpenWa {
    url: String,
    kunci: String,
    sesi: String,
}

impl Telegram {
    pub fn dari_env() -> Option<Self> {
        Some(Self { token: env("TELEGRAM_BOT_TOKEN")?, chat: env("TELEGRAM_CHAT_ID")? })
    }
    pub async fn kirim(&self, teks: &str) -> AppResult<()> {
        let url = format!("https://api.telegram.org/bot{}/sendMessage", self.token);
        let res = http()
            .post(url)
            .json(&json!({ "chat_id": self.chat, "text": teks, "disable_web_page_preview": true }))
            .send()
            .await?;
        if !res.status().is_success() {
            let t = res.text().await.unwrap_or_default();
            return Err(AppError::new(502, format!("Telegram menolak pesan. Cek TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID. ({})", potong(&t, 160))));
        }
        Ok(())
    }
}

impl OpenWa {
    pub fn dari_env() -> Option<Self> {
        Some(Self {
            url: env("OPENWA_URL")?.trim_end_matches('/').to_string(),
            kunci: env("OPENWA_API_KEY")?,
            sesi: env("OPENWA_SESSION").unwrap_or_else(|| "default".into()),
        })
    }
    pub async fn kirim(&self, nomor: &str, teks: &str) -> AppResult<()> {
        let n = nomor_wa(nomor).ok_or_else(|| AppError::bad_request("Nomor WhatsApp tidak valid."))?;
        let url = format!("{}/api/sessions/{}/messages/send-text", self.url, self.sesi);
        let res = http()
            .post(url)
            .header("X-API-Key", &self.kunci)
            .json(&json!({ "chatId": format!("{n}@c.us"), "text": teks }))
            .send()
            .await
            .map_err(|_| AppError::new(502, "Server OpenWA tidak bisa dihubungi. Pastikan komputernya menyala dan OPENWA_URL benar."))?;
        if !res.status().is_success() {
            let s = res.status();
            let t = res.text().await.unwrap_or_default();
            return Err(AppError::new(502, format!("OpenWA menolak pesan ({s}). Cek OPENWA_API_KEY / sesi sudah scan QR. ({})", potong(&t, 160))));
        }
        Ok(())
    }
}

fn potong(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

/// 0812-3456 / +62 812 / 812 -> 628123456. None kalau terlalu pendek.
pub fn nomor_wa(s: &str) -> Option<String> {
    let d: String = s.chars().filter(|c| c.is_ascii_digit()).collect();
    let d = if let Some(r) = d.strip_prefix('0') {
        format!("62{r}")
    } else if d.starts_with('8') {
        format!("62{d}")
    } else {
        d
    };
    (d.len() >= 9 && d.len() <= 15).then_some(d)
}

fn angka(v: &Value) -> String {
    match v.as_f64() {
        Some(f) if f.fract().abs() < 1e-9 => {
            // titik ribuan gaya Indonesia
            let s = format!("{}", f.abs() as i64);
            let mut out = String::new();
            for (i, c) in s.chars().enumerate() {
                if i > 0 && (s.len() - i) % 3 == 0 {
                    out.push('.');
                }
                out.push(c);
            }
            if f < 0.0 { format!("-{out}") } else { out }
        }
        Some(f) => format!("{:.1}", f).replace('.', ","),
        None => "-".into(),
    }
}

/// Teks ringkasan pagi dari hasil `dashboard::compute`.
pub fn teks_ringkasan(d: &Value, usaha: &str, tanggal: &str, link: Option<&str>) -> String {
    let k = &d["kpi"];
    let items = d["items"].as_array().cloned().unwrap_or_default();
    let mut perlu: Vec<&Value> = items.iter().filter(|i| matches!(i["restock"].as_str(), Some("SEKARANG") | Some("SEGERA"))).collect();
    perlu.sort_by(|a, b| {
        let x = a["habisDalam"].as_f64().unwrap_or(f64::MAX);
        let y = b["habisDalam"].as_f64().unwrap_or(f64::MAX);
        x.partial_cmp(&y).unwrap_or(std::cmp::Ordering::Equal)
    });
    let belum = items.iter().filter(|i| i["statusSO"] == "BELUM").count();
    let mut l = vec![format!("📦 Ringkasan stok {}", if usaha.is_empty() { "hari ini".to_string() } else { usaha.to_string() }), tanggal.to_string(), String::new()];
    if perlu.is_empty() {
        l.push("✅ Tidak ada barang yang perlu dipesan.".into());
    } else {
        l.push(format!("🛒 Perlu dipesan: {} barang", perlu.len()));
        for i in perlu.iter().take(8) {
            let habis = i["habisDalam"].as_f64().map(|h| if h <= 0.5 { " (habis hari ini)".to_string() } else { format!(" (habis ±{} hari)", h.round()) }).unwrap_or_default();
            l.push(format!(
                "• {}: sisa {} {}{} → pesan {}",
                cell_str(i.get("nama")),
                angka(&i["stokKini"]),
                cell_str(i.get("satuan")),
                habis,
                angka(&i["saranQty"])
            ));
        }
        if perlu.len() > 8 {
            l.push(format!("• … dan {} lainnya", perlu.len() - 8));
        }
    }
    l.push(String::new());
    if let Some(a) = k["akurasi"].as_f64() {
        l.push(format!("🎯 Akurasi opname: {}%", angka(&json!((a * 10.0).round() / 10.0))));
    }
    if belum > 0 {
        l.push(format!("📝 Belum pernah diopname: {belum} barang"));
    }
    if let Some(v) = k["nilaiKurang"].as_f64().filter(|v| *v > 0.0) {
        l.push(format!("⚠️ Nilai selisih kurang: Rp {}", angka(&json!(v.round()))));
    }
    l.push(format!(
        "🔁 {} hari terakhir: {} kali terima, {} kali keluar",
        d["periode"]["hari"].as_f64().unwrap_or(1.0),
        angka(&k["masukTrx"]),
        angka(&k["keluarTrx"])
    ));
    if let Some(u) = link {
        l.push(String::new());
        l.push(format!("Buka aplikasi: {u}"));
    }
    l.join("\n")
}

#[cfg(test)]
mod tes {
    use super::*;

    #[test]
    fn nomor() {
        assert_eq!(nomor_wa("0812-3456-789").as_deref(), Some("628123456789"));
        assert_eq!(nomor_wa("+62 812 3456 789").as_deref(), Some("628123456789"));
        assert_eq!(nomor_wa("812345678").as_deref(), Some("62812345678"));
        assert_eq!(nomor_wa("123"), None);
    }

    #[test]
    fn ringkasan() {
        let d = json!({
            "periode": { "hari": 1 },
            "kpi": { "akurasi": 92.5, "nilaiKurang": 15000.0, "masukTrx": 2, "keluarTrx": 5 },
            "items": [
                { "nama": "Susu", "satuan": "ml", "stokKini": 1500.0, "habisDalam": 1.2, "saranQty": 12000.0, "restock": "SEKARANG", "statusSO": "SESUAI" },
                { "nama": "Gula", "satuan": "gr", "stokKini": 9000.0, "habisDalam": 20.0, "saranQty": 0.0, "restock": "AMAN", "statusSO": "BELUM" }
            ]
        });
        let t = teks_ringkasan(&d, "Kedai", "Senin, 7 Desember 2026", Some("https://x.app"));
        assert!(t.contains("Perlu dipesan: 1 barang"));
        assert!(t.contains("Susu: sisa 1.500 ml (habis ±1 hari) → pesan 12.000"));
        assert!(t.contains("Akurasi opname: 92,5%"));
        assert!(t.contains("Belum pernah diopname: 1 barang"));
        assert!(t.contains("Rp 15.000"));
        assert!(t.ends_with("https://x.app"));
    }
}
