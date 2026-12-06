use http_body_util::BodyExt;
use jsonwebtoken::{encode, Algorithm, EncodingKey, Header};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::env;
use std::time::{SystemTime, UNIX_EPOCH};
use vercel_runtime::{run, Body, Error, Request, Response, StatusCode};

#[derive(Deserialize)]
struct BatchPayload {
    baris: Vec<BarisSdm>,
}

#[derive(Deserialize)]
struct BarisSdm {
    id: String,
    #[serde(default = "default_tipe")]
    tipe: String, // "absensi" atau "jadwal"
    petugas: String,
    #[serde(default)]
    jenis: String,   // "Masuk" / "Pulang"
    #[serde(default)]
    waktu: String,
    #[serde(default)]
    tanggal: String,
    #[serde(default)]
    minggu: String,  // untuk SDM_Jadwal
    #[serde(default)]
    hari: String,    // untuk SDM_Jadwal
    #[serde(default)]
    shift: String,   // untuk SDM_Jadwal
}

fn default_tipe() -> String {
    "absensi".to_string()
}

#[derive(Deserialize)]
struct ServiceAccount {
    client_email: String,
    private_key: String,
}

#[derive(Serialize)]
struct Claims<'a> {
    iss: &'a str,
    scope: &'a str,
    aud: &'a str,
    exp: u64,
    iat: u64,
}

async fn get_google_token(client: &Client, sa: &ServiceAccount) -> Result<String, String> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs();

    let claims = Claims {
        iss: &sa.client_email,
        scope: "https://www.googleapis.com/auth/spreadsheets",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
    };

    let key = EncodingKey::from_rsa_pem(sa.private_key.as_bytes())
        .map_err(|e| format!("Invalid private key: {}", e))?;
    let jwt = encode(&Header::new(Algorithm::RS256), &claims, &key)
        .map_err(|e| format!("JWT encode error: {}", e))?;

    let resp = client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
            ("assertion", &jwt),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let body: Value = resp.json().await.map_err(|e| e.to_string())?;
    body["access_token"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| format!("Gagal ambil token Google: {}", body))
}

async fn ambil_id_eksisting(
    client: &Client,
    token: &str,
    sheet_id: &str,
    nama_tab: &str,
) -> Result<HashSet<String>, String> {
    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}/values/{}!A:A",
        sheet_id, nama_tab
    );
    let resp = client
        .get(&url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Err(format!("Gagal baca tab {}: HTTP {}", nama_tab, resp.status()));
    }

    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    let mut set = HashSet::new();
    if let Some(rows) = data["values"].as_array() {
        for r in rows {
            if let Some(id) = r.get(0).and_then(|v| v.as_str()) {
                set.insert(id.to_string());
            }
        }
    }
    Ok(set)
}

async fn tambah_baris_sheet(
    client: &Client,
    token: &str,
    sheet_id: &str,
    nama_tab: &str,
    values: Vec<Vec<String>>,
) -> Result<(), String> {
    if values.is_empty() {
        return Ok(());
    }
    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}/values/{}!A:E:append?valueInputOption=USER_ENTERED",
        sheet_id, nama_tab
    );
    let resp = client
        .post(&url)
        .bearer_auth(token)
        .json(&json!({ "values": values }))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        let err_text = resp.text().await.unwrap_or_default();
        return Err(format!("Gagal tulis ke {}: {}", nama_tab, err_text));
    }
    Ok(())
}

pub async fn handler(req: Request) -> Result<Response<Body>, Error> {
    if req.method() != "POST" {
        return Ok(Response::builder()
            .status(StatusCode::METHOD_NOT_ALLOWED)
            .body(Body::from("Method Not Allowed"))?);
    }

    let body_bytes = req.into_body().collect().await?.to_bytes();
    let payload: BatchPayload = match serde_json::from_slice(&body_bytes) {
        Ok(p) => p,
        Err(e) => {
            return Ok(Response::builder()
                .status(StatusCode::BAD_REQUEST)
                .body(Body::from(format!("Format JSON tidak valid: {}", e)))?);
        }
    };

    // Samakan nama env var di bawah jika core/lib.rs Anda memakai nama berbeda
    let sheet_id = env::var("GOOGLE_SHEETS_ID")
        .or_else(|_| env::var("SPREADSHEET_ID"))
        .or_else(|_| env::var("SHEET_ID"))
        .map_err(|_| Error::from("Env ID Spreadsheet belum diatur"))?;

    let sa_json = env::var("GOOGLE_SERVICE_ACCOUNT_JSON")
        .or_else(|_| env::var("SERVICE_ACCOUNT_JSON"))
        .map_err(|_| Error::from("Env Service Account JSON belum diatur"))?;

    let sa: ServiceAccount = serde_json::from_str(&sa_json)?;
    let client = Client::new();

    let token = match get_google_token(&client, &sa).await {
        Ok(t) => t,
        Err(e) => {
            return Ok(Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Body::from(e))?);
        }
    };

    let mut baris_absensi = Vec::new();
    let mut baris_jadwal = Vec::new();

    for item in payload.baris {
        if item.tipe == "jadwal" {
            baris_jadwal.push(item);
        } else {
            baris_absensi.push(item);
        }
    }

    if !baris_absensi.is_empty() {
        let eksisting = ambil_id_eksisting(&client, &token, &sheet_id, "SDM_Absensi")
            .await
            .unwrap_or_default();
        let nilai: Vec<Vec<String>> = baris_absensi
            .into_iter()
            .filter(|b| !eksisting.contains(&b.id))
            .map(|b| vec![b.id, b.waktu, b.petugas, b.jenis, b.tanggal])
            .collect();

        if let Err(e) = tambah_baris_sheet(&client, &token, &sheet_id, "SDM_Absensi", nilai).await {
            return Ok(Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Body::from(e))?);
        }
    }

    if !baris_jadwal.is_empty() {
        let eksisting = ambil_id_eksisting(&client, &token, &sheet_id, "SDM_Jadwal")
            .await
            .unwrap_or_default();
        let nilai: Vec<Vec<String>> = baris_jadwal
            .into_iter()
            .filter(|b| !eksisting.contains(&b.id))
            .map(|b| vec![b.id, b.minggu, b.petugas, b.hari, b.shift])
            .collect();

        if let Err(e) = tambah_baris_sheet(&client, &token, &sheet_id, "SDM_Jadwal", nilai).await {
            return Ok(Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Body::from(e))?);
        }
    }

    Ok(Response::builder()
        .status(StatusCode::OK)
        .header("Content-Type", "application/json")
        .body(Body::from(r#"{"ok":true}"#))?)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(handler).await
}
