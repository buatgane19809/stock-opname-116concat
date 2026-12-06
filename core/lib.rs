//! Kode bersama untuk semua Serverless Function (api/*.rs).
//!
//! Isi:
//! - Autentikasi Google Service Account (JWT RS256 -> OAuth2 access token) tanpa SDK berat.
//! - Klien kecil Google Sheets API v4 (batchGet + append).
//! - Kunci akses aplikasi (APP_ACCESS_KEY) dan token login petugas (JWT HS256).
//! - Helper HTTP (baca body JSON, kirim respons JSON).

pub mod dashboard;
pub mod induk;
pub mod notif;
pub mod restock;

use http_body_util::BodyExt;
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use vercel_runtime::{Request, Response, ResponseBody};

pub type Resp = Response<ResponseBody>;

// ---------------------------------------------------------------------------
// Error yang bisa dikirim ke frontend
// ---------------------------------------------------------------------------

#[derive(Debug)]
pub struct AppError {
    pub status: u16,
    pub message: String,
}

impl AppError {
    pub fn new(status: u16, message: impl Into<String>) -> Self {
        Self { status, message: message.into() }
    }
    pub fn bad_request(m: impl Into<String>) -> Self {
        Self::new(400, m)
    }
    pub fn unauthorized(m: impl Into<String>) -> Self {
        Self::new(401, m)
    }
    pub fn server(m: impl Into<String>) -> Self {
        Self::new(500, m)
    }
}

impl<E: std::fmt::Display> From<E> for AppError {
    fn from(e: E) -> Self {
        AppError::server(e.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;

/// Jalankan handler dan ubah hasil/error menjadi respons JSON.
pub fn finish(result: AppResult<Value>) -> Result<Resp, vercel_runtime::Error> {
    match result {
        Ok(body) => json_response(200, body),
        Err(e) => json_response(e.status, json!({ "ok": false, "error": e.message })),
    }
}

pub fn json_response(status: u16, body: Value) -> Result<Resp, vercel_runtime::Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json; charset=utf-8")
        .header("cache-control", "no-store")
        .body(ResponseBody::from(body))?)
}

/// Respons non-JSON (gambar, manifest) dengan cache CDN singkat.
pub fn raw_response(status: u16, content_type: &str, cache: &str, body: Vec<u8>) -> Result<Resp, vercel_runtime::Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", content_type)
        .header("cache-control", cache)
        .body(ResponseBody::from(body))?)
}

/// Baca tab Pengaturan (Kunci | Nilai) jadi map.
pub fn pengaturan_map(rows: &[Vec<Value>]) -> serde_json::Map<String, Value> {
    let mut m = serde_json::Map::new();
    for r in rows {
        let k = cell_str(r.first());
        if !k.is_empty() {
            m.insert(k, Value::String(cell_str(r.get(1))));
        }
    }
    m
}

pub fn header(req: &Request, name: &str) -> Option<String> {
    req.headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
}

pub fn require_method(req: &Request, method: &str) -> AppResult<()> {
    if req.method().as_str().eq_ignore_ascii_case(method) {
        Ok(())
    } else {
        Err(AppError::new(405, format!("Gunakan method {method}")))
    }
}

pub async fn read_json<T: DeserializeOwned>(req: Request) -> AppResult<T> {
    let bytes = req
        .into_body()
        .collect()
        .await
        .map_err(|e| AppError::bad_request(format!("Gagal membaca data: {e}")))?
        .to_bytes();
    if bytes.len() > 2_000_000 {
        return Err(AppError::new(413, "Data terlalu besar, kirim bertahap."));
    }
    serde_json::from_slice(&bytes).map_err(|e| AppError::bad_request(format!("Format data salah: {e}")))
}

// ---------------------------------------------------------------------------
// Konfigurasi dari Environment Variables
// ---------------------------------------------------------------------------

pub struct Config {
    pub spreadsheet_id: String,
    pub sa_email: String,
    pub private_key: String,
    pub access_key: String,
}

fn env_required(name: &str) -> AppResult<String> {
    match std::env::var(name) {
        Ok(v) if !v.trim().is_empty() => Ok(v.trim().to_string()),
        _ => Err(AppError::server(format!(
            "Environment variable {name} belum diisi di Vercel (Settings > Environment Variables)."
        ))),
    }
}

impl Config {
    pub fn load() -> AppResult<Self> {
        let raw_key = env_required("GOOGLE_PRIVATE_KEY")?;
        Ok(Self {
            spreadsheet_id: env_required("GOOGLE_SPREADSHEET_ID")?,
            sa_email: env_required("GOOGLE_SERVICE_ACCOUNT_EMAIL")?,
            private_key: normalize_private_key(&raw_key),
            access_key: env_required("APP_ACCESS_KEY")?,
        })
    }
}

/// Private key dari file JSON biasanya ditempel dengan "\n" literal dan kadang
/// masih ada tanda kutip. Rapikan supaya jadi PEM yang valid.
pub fn normalize_private_key(raw: &str) -> String {
    let mut k = raw.trim().to_string();
    if (k.starts_with('"') && k.ends_with('"')) || (k.starts_with('\'') && k.ends_with('\'')) {
        k = k[1..k.len() - 1].to_string();
    }
    k = k.replace("\\n", "\n").replace("\r\n", "\n");
    if !k.ends_with('\n') {
        k.push('\n');
    }
    k
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or(Duration::ZERO).as_secs()
}

// ---------------------------------------------------------------------------
// Google OAuth2 dengan Service Account (JWT Bearer Grant)
// ---------------------------------------------------------------------------

const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE: &str = "https://www.googleapis.com/auth/spreadsheets";

#[derive(Serialize)]
struct GoogleClaims<'a> {
    iss: &'a str,
    scope: &'a str,
    aud: &'a str,
    iat: u64,
    exp: u64,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    expires_in: u64,
}

/// Cache token di memori. Instance function yang masih "hangat" tidak perlu minta token baru.
static TOKEN_CACHE: OnceLock<Mutex<Option<(String, u64)>>> = OnceLock::new();
static HTTP: OnceLock<reqwest::Client> = OnceLock::new();

pub fn http() -> &'static reqwest::Client {
    HTTP.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(8)) // aman di bawah batas 10 detik Vercel
            .build()
            .expect("reqwest client")
    })
}

pub async fn google_access_token(cfg: &Config) -> AppResult<String> {
    let cache = TOKEN_CACHE.get_or_init(|| Mutex::new(None));
    if let Some((tok, exp)) = cache.lock().ok().and_then(|g| g.clone()) {
        if exp > now_secs() + 60 {
            return Ok(tok);
        }
    }

    let iat = now_secs();
    let claims = GoogleClaims {
        iss: &cfg.sa_email,
        scope: SHEETS_SCOPE,
        aud: TOKEN_URL,
        iat,
        exp: iat + 3600,
    };
    let key = EncodingKey::from_rsa_pem(cfg.private_key.as_bytes()).map_err(|e| {
        AppError::server(format!(
            "GOOGLE_PRIVATE_KEY tidak valid ({e}). Salin seluruh isi private_key termasuk BEGIN/END."
        ))
    })?;
    let assertion = jsonwebtoken::encode(&Header::new(Algorithm::RS256), &claims, &key)?;

    let body = format!(
        "grant_type={}&assertion={}",
        "urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer", assertion
    );
    let res = http()
        .post(TOKEN_URL)
        .header("content-type", "application/x-www-form-urlencoded")
        .body(body)
        .send()
        .await?;
    if !res.status().is_success() {
        let text = res.text().await.unwrap_or_default();
        return Err(AppError::server(format!(
            "Login ke Google gagal. Cek email & private key Service Account. Detail: {text}"
        )));
    }
    let tr: TokenResponse = res.json().await?;
    if let Ok(mut g) = cache.lock() {
        *g = Some((tr.access_token.clone(), iat + tr.expires_in));
    }
    Ok(tr.access_token)
}

// ---------------------------------------------------------------------------
// Google Sheets API v4
// ---------------------------------------------------------------------------

pub struct Sheets {
    pub cfg: Config,
    token: String,
}

const SHEETS_BASE: &str = "https://sheets.googleapis.com/v4/spreadsheets";

fn enc(s: &str) -> String {
    // URL-encode sederhana untuk nama range (mis. "Log_SO!A1")
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

impl Sheets {
    pub async fn connect(cfg: Config) -> AppResult<Self> {
        let token = google_access_token(&cfg).await?;
        Ok(Self { cfg, token })
    }

    async fn check(res: reqwest::Response) -> AppResult<Value> {
        let status = res.status();
        let text = res.text().await?;
        if !status.is_success() {
            let hint = if status.as_u16() == 403 {
                " (Pastikan Google Sheet sudah di-Share ke email Service Account sebagai Editor, dan Google Sheets API sudah di-Enable.)"
            } else if status.as_u16() == 404 {
                " (Cek GOOGLE_SPREADSHEET_ID.)"
            } else if text.contains("Unable to parse range") {
                " (Ada tab yang belum dibuat / namanya beda. Wajib ada tab: Master_Barang, Log_SO, Barang_Masuk, Barang_Keluar, Order_Gudang, Petugas, Pengaturan, Supplier.)"
            } else if status.as_u16() == 429 {
                " (Terlalu banyak permintaan ke Google, tunggu 1 menit lalu coba lagi.)"
            } else {
                ""
            };
            return Err(AppError::new(
                502,
                format!("Google Sheets error {status}{hint}: {text}"),
            ));
        }
        Ok(serde_json::from_str(&text).unwrap_or(Value::Null))
    }

    /// Ambil beberapa range sekaligus (1 request). `render` = UNFORMATTED_VALUE / FORMATTED_VALUE.
    pub async fn batch_get(&self, ranges: &[&str], render: &str) -> AppResult<Vec<Vec<Vec<Value>>>> {
        let mut url = format!(
            "{SHEETS_BASE}/{}/values:batchGet?valueRenderOption={render}&dateTimeRenderOption=FORMATTED_STRING",
            self.cfg.spreadsheet_id
        );
        for r in ranges {
            url.push_str("&ranges=");
            url.push_str(&enc(r));
        }
        let res = http().get(url).bearer_auth(&self.token).send().await?;
        let v = Self::check(res).await?;
        let mut out = Vec::new();
        if let Some(arr) = v.get("valueRanges").and_then(|x| x.as_array()) {
            for vr in arr {
                let rows: Vec<Vec<Value>> = vr
                    .get("values")
                    .and_then(|x| x.as_array())
                    .map(|rows| {
                        rows.iter()
                            .map(|r| r.as_array().cloned().unwrap_or_default())
                            .collect()
                    })
                    .unwrap_or_default();
                out.push(rows);
            }
        }
        while out.len() < ranges.len() {
            out.push(Vec::new());
        }
        Ok(out)
    }

    /// Daftar tab: (sheetId, judul).
    pub async fn sheet_list(&self) -> AppResult<Vec<(i64, String)>> {
        let url = format!("{SHEETS_BASE}/{}?fields=sheets.properties(sheetId,title)", self.cfg.spreadsheet_id);
        let res = http().get(url).bearer_auth(&self.token).send().await?;
        let v = Self::check(res).await?;
        Ok(v.get("sheets")
            .and_then(|x| x.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|s| {
                        let p = s.get("properties")?;
                        Some((p.get("sheetId")?.as_i64()?, p.get("title")?.as_str()?.to_string()))
                    })
                    .collect()
            })
            .unwrap_or_default())
    }

    /// spreadsheets.batchUpdate (hapus baris, tambah tab, dll.)
    pub async fn batch_update(&self, requests: Vec<Value>) -> AppResult<Value> {
        let url = format!("{SHEETS_BASE}/{}:batchUpdate", self.cfg.spreadsheet_id);
        let res = http().post(url).bearer_auth(&self.token).json(&json!({ "requests": requests })).send().await?;
        Self::check(res).await
    }

    /// Tulis beberapa range sekaligus (values:batchUpdate, RAW = disimpan apa adanya).
    pub async fn update_values(&self, data: Vec<(String, Vec<Vec<Value>>)>) -> AppResult<()> {
        self.update_values_mode(data, "RAW").await
    }

    /// Sama seperti update_values, tapi bisa USER_ENTERED (dibutuhkan untuk menulis rumus).
    pub async fn update_values_mode(&self, data: Vec<(String, Vec<Vec<Value>>)>, mode: &str) -> AppResult<()> {
        if data.is_empty() {
            return Ok(());
        }
        let url = format!("{SHEETS_BASE}/{}/values:batchUpdate", self.cfg.spreadsheet_id);
        let body = json!({
            "valueInputOption": mode,
            "data": data.into_iter().map(|(range, values)| json!({ "range": range, "majorDimension": "ROWS", "values": values })).collect::<Vec<_>>(),
        });
        let res = http().post(url).bearer_auth(&self.token).json(&body).send().await?;
        Self::check(res).await?;
        Ok(())
    }

    /// Baca metadata spreadsheet (mis. fields=sheets(properties,protectedRanges)).
    pub async fn meta(&self, fields: &str) -> AppResult<Value> {
        let url = format!("{SHEETS_BASE}/{}?fields={}", self.cfg.spreadsheet_id, enc(fields));
        let res = http().get(url).bearer_auth(&self.token).send().await?;
        Self::check(res).await
    }

    /// Tambah baris (RAW) mulai dari `range` (mis. "Master_Barang!A1:C1") dan kembalikan
    /// range yang ditulis Google (mis. "Master_Barang!A15:C17") supaya kolom lain bisa diisi menyusul.
    pub async fn append_raw(&self, range: &str, rows: Vec<Vec<Value>>) -> AppResult<String> {
        let url = format!(
            "{SHEETS_BASE}/{}/values/{}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
            self.cfg.spreadsheet_id,
            enc(range)
        );
        let res = http().post(url).bearer_auth(&self.token).json(&json!({ "majorDimension": "ROWS", "values": rows })).send().await?;
        let v = Self::check(res).await?;
        Ok(v.pointer("/updates/updatedRange").and_then(|x| x.as_str()).unwrap_or_default().to_string())
    }

    /// Tambah banyak baris sekaligus ke sebuah tab (spreadsheets.values.append) = 1 write request.
    pub async fn append(&self, sheet: &str, rows: Vec<Vec<Value>>) -> AppResult<usize> {
        if rows.is_empty() {
            return Ok(0);
        }
        let n = rows.len();
        let url = format!(
            "{SHEETS_BASE}/{}/values/{}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS",
            self.cfg.spreadsheet_id,
            enc(&format!("{sheet}!A1"))
        );
        let res = http()
            .post(url)
            .bearer_auth(&self.token)
            .json(&json!({ "majorDimension": "ROWS", "values": rows }))
            .send()
            .await?;
        Self::check(res).await?;
        Ok(n)
    }
}

// ---------------------------------------------------------------------------
// Helper nilai sel
// ---------------------------------------------------------------------------

/// Ubah nilai sel jadi teks (angka bulat tanpa ".0").
pub fn cell_str(v: Option<&Value>) -> String {
    match v {
        Some(Value::String(s)) => s.trim().to_string(),
        Some(Value::Number(n)) => {
            if let Some(f) = n.as_f64() {
                if f.fract() == 0.0 && f.abs() < 1e15 {
                    return format!("{}", f as i64);
                }
                return f.to_string();
            }
            n.to_string()
        }
        Some(Value::Bool(b)) => b.to_string(),
        _ => String::new(),
    }
}

pub fn cell_num(v: Option<&Value>) -> Option<f64> {
    match v {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::String(s)) => s.trim().replace(',', ".").parse().ok(),
        _ => None,
    }
}

/// Teks untuk ditulis ke Sheets. Diberi awalan ' supaya Sheets tidak mengubahnya
/// jadi angka/rumus (mis. SKU "00123" tetap "00123", teks "=..." tidak dijalankan).
pub fn txt(s: &str) -> Value {
    let s = s.trim();
    if s.is_empty() {
        Value::String(String::new())
    } else {
        Value::String(format!("'{s}"))
    }
}

pub fn num(n: f64) -> Value {
    serde_json::Number::from_f64(n).map(Value::Number).unwrap_or(Value::Null)
}

/// Tanggal/jam dari HP petugas. Hanya izinkan karakter aman supaya bisa diparse Sheets.
pub fn datetime_cell(s: &str) -> Value {
    let clean: String = s
        .chars()
        .filter(|c| c.is_ascii_digit() || matches!(c, '-' | ':' | ' ' | '/'))
        .collect();
    Value::String(clean.trim().to_string())
}

// ---------------------------------------------------------------------------
// Kunci akses aplikasi + token login petugas
// ---------------------------------------------------------------------------

/// Cek header `x-app-key` sama dengan APP_ACCESS_KEY.
pub fn require_app_key(req: &Request, cfg_key: &str) -> AppResult<()> {
    let given = header(req, "x-app-key").unwrap_or_default();
    if !given.is_empty() && constant_eq(given.as_bytes(), cfg_key.as_bytes()) {
        Ok(())
    } else {
        Err(AppError::unauthorized("Kode akses salah. Tanyakan kode akses ke admin."))
    }
}

fn constant_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[derive(Serialize, Deserialize)]
pub struct SessionClaims {
    pub sub: String, // nama petugas
    pub exp: u64,
    pub iat: u64,
}

const SESSION_DAYS: u64 = 30;

fn session_secret(access_key: &str) -> Vec<u8> {
    format!("so-session::{access_key}").into_bytes()
}

pub fn issue_session(access_key: &str, petugas: &str) -> AppResult<String> {
    let iat = now_secs();
    let claims = SessionClaims {
        sub: petugas.to_string(),
        iat,
        exp: iat + SESSION_DAYS * 86400,
    };
    Ok(jsonwebtoken::encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(&session_secret(access_key))?,
    )?)
}

/// Ambil nama petugas dari header `Authorization: Bearer <token>`.
pub fn require_session(req: &Request, access_key: &str) -> AppResult<String> {
    let auth = header(req, "authorization").unwrap_or_default();
    let token = auth
        .strip_prefix("Bearer ")
        .or_else(|| auth.strip_prefix("bearer "))
        .unwrap_or("")
        .trim();
    if token.is_empty() {
        return Err(AppError::unauthorized("Silakan login dulu."));
    }
    let data = jsonwebtoken::decode::<SessionClaims>(
        token,
        &DecodingKey::from_secret(&session_secret(access_key))?,
        &Validation::new(Algorithm::HS256),
    )
    .map_err(|_| AppError::unauthorized("Sesi login habis atau tidak valid. Silakan login ulang."))?;
    Ok(data.claims.sub)
}

/// Baca ID_Entri yang sudah tersimpan agar kiriman ulang (misal sinyal putus) tidak dobel.
pub fn existing_ids(rows: &[Vec<Value>]) -> std::collections::HashSet<String> {
    rows.iter()
        .filter_map(|r| r.first())
        .map(|v| cell_str(Some(v)))
        .filter(|s| !s.is_empty())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_normalization() {
        let k = normalize_private_key("\"-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n\"");
        assert!(k.starts_with("-----BEGIN PRIVATE KEY-----\nABC\n"));
        assert!(k.ends_with("-----END PRIVATE KEY-----\n"));
    }

    #[test]
    fn session_roundtrip() {
        let t = issue_session("rahasia", "SADAM").unwrap();
        let d = jsonwebtoken::decode::<SessionClaims>(
            &t,
            &DecodingKey::from_secret(&session_secret("rahasia")).unwrap(),
            &Validation::new(Algorithm::HS256),
        )
        .unwrap();
        assert_eq!(d.claims.sub, "SADAM");
        assert!(jsonwebtoken::decode::<SessionClaims>(
            &t,
            &DecodingKey::from_secret(&session_secret("lain")).unwrap(),
            &Validation::new(Algorithm::HS256),
        )
        .is_err());
    }

    #[test]
    fn cells() {
        assert_eq!(cell_str(Some(&json!(12.0))), "12");
        assert_eq!(cell_str(Some(&json!(1.5))), "1.5");
        assert_eq!(txt("00123"), json!("'00123"));
        assert_eq!(datetime_cell("2026-12-06 08:30:00<script>"), json!("2026-12-06 08:30:00"));
        assert_eq!(enc("Log_SO!A1"), "Log_SO%21A1");
    }
}
