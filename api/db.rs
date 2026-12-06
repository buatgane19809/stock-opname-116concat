//! Database & Migrasi (satu Serverless Function, dipanggil lewat rewrite di vercel.json):
//!
//! POST /api/db/siapkan  { "coba": true|false }
//!      Periksa tab + judul kolom template. Yang belum ada dibuat. Tidak pernah menghapus/menimpa data.
//!      coba = true: hanya laporan, tidak menulis apa pun.
//! POST /api/db/kunci    { "pasang": true|false|null }
//!      Pasang / lepas perlindungan "mode peringatan" di semua tab template. null = cek status saja.
//! POST /api/impor/batch { "jenis": "barang|petugas|pemasok", "data": [...], "coba": bool }
//!      Impor hasil migrasi. Buat tab Cadangan_YYYYMMDD_<Tab> dulu, kode/nama yang sudah ada dilewati.
//! POST /api/db?f=sdm    { "baris": [...] }
//!      Simpan batch absensi & jadwal modul SDM ke tab SDM_Absensi dan SDM_Jadwal.
//! Header: Authorization: Bearer <token>

use serde_json::{Map, Value, json};
use so_core::induk::{self, Jenis, RUMUS_STOK, TEMPLATE};
use so_core::*;
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Resp, Error> {
    finish(jalan(req).await)
}

const DESKRIPSI_KUNCI: &str = "Dikunci aplikasi Stock Opname: ubah data lewat aplikasi";

fn query(req: &Request, k: &str) -> Option<String> {
    req.uri().query()?.split('&').find_map(|p| {
        let (a, b) = p.split_once('=')?;
        (a == k).then(|| b.to_string())
    })
}

async fn jalan(req: Request) -> AppResult<Value> {
    require_method(&req, "POST")?;
    let cfg = Config::load()?;
    require_session(&req, &cfg.access_key)?;
    let f = query(&req, "f").unwrap_or_default();
    let body: Value = read_json(req).await.unwrap_or(Value::Null);
    let sheets = Sheets::connect(cfg).await?;
    match f.as_str() {
        "siapkan" => siapkan(&sheets, body.get("coba").and_then(Value::as_bool).unwrap_or(false)).await,
        "kunci" => kunci(&sheets, body.get("pasang").and_then(Value::as_bool)).await,
        "impor" => {
            let jenis = body
                .get("jenis")
                .and_then(Value::as_str)
                .ok_or_else(|| AppError::bad_request("Data impor tidak valid: jenis kosong"))?
                .to_string();
            let data: Vec> = body
                .get("data")
                .and_then(Value::as_array)
                .ok_or_else(|| AppError::bad_request("Data impor tidak valid: data bukan array"))?
                .iter()
                .filter_map(|v| v.as_object().cloned())
                .collect();
            let coba = body.get("coba").and_then(Value::as_bool).unwrap_or(false);
            impor(&sheets, BodyImpor { jenis, data, coba }).await
        }
        "sdm" => sdm_simpan(&sheets, &body).await,
        _ => Err(AppError::bad_request("Fungsi tidak dikenal.")),
    }
}

struct InfoTab {
    id: i64,
    judul: String,
    kolom: i64,
}

async fn daftar_tab(sheets: &Sheets) -> AppResult<Vec<InfoTab>> {
    let v = sheets.meta("sheets.properties(sheetId,title,gridProperties.columnCount)").await?;
    Ok(v.get("sheets")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(|s| {
                    let p = s.get("properties")?;
                    Some(InfoTab {
                        id: p.get("sheetId")?.as_i64()?,
                        judul: p.get("title")?.as_str()?.to_string(),
                        kolom: p.pointer("/gridProperties/columnCount").and_then(Value::as_i64).unwrap_or(26),
                    })
                })
                .collect()
        })
        .unwrap_or_default())
}

// ---------------------------------------------------------------------------
// Periksa & siapkan
// ---------------------------------------------------------------------------

async fn siapkan(sheets: &Sheets, coba: bool) -> AppResult<Value> {
    let tabs = daftar_tab(sheets).await?;
    let ada: Vec<&str> = TEMPLATE.iter().map(|(t, _)| *t).filter(|t| tabs.iter().any(|x| x.judul == *t)).collect();
    let ranges: Vec<String> = ada.iter().map(|t| format!("{t}!1:1")).collect();
    let refs: Vec<&str> = ranges.iter().map(String::as_str).collect();
    let judul_now = if refs.is_empty() { vec![] } else { sheets.batch_get(&refs, "FORMATTED_VALUE").await? };

    let mut laporan = Vec::new();
    let mut tab_baru = Vec::new();
    let mut perlebar = Vec::new();
    let mut tulis_raw: Vec<(String, Vec<Vec<Value>>)> = Vec::new();
    let mut tulis_rumus: Vec<(String, Vec<Vec<Value>>)> = Vec::new();

    for (tab, kolom) in TEMPLATE {
        let n = kolom.len();
        let akhir = induk::huruf(n - 1);
        match tabs.iter().find(|x| x.judul == *tab) {
            None => {
                tab_baru.push(json!({ "addSheet": { "properties": { "title": tab, "gridProperties": { "frozenRowCount": 1 } } } }));
                if *tab == "Master_Barang" {
                    tulis_raw.push((format!("{tab}!A1:C1"), vec![kolom[0..3].iter().map(|h| json!(h)).collect()]));
                    tulis_raw.push((format!("{tab}!E1:{akhir}1"), vec![kolom[4..].iter().map(|h| json!(h)).collect()]));
                    tulis_rumus.push((format!("{tab}!D1"), vec![vec![json!(RUMUS_STOK)]]));
                } else {
                    tulis_raw.push((format!("{tab}!A1:{akhir}1"), vec![kolom.iter().map(|h| json!(h)).collect()]));
                }
                laporan.push(json!({ "tab": tab, "status": "dibuat", "catatan": "Tab belum ada, dibuat lengkap dengan judul kolom." }));
            }
            Some(info) => {
                let idx = ada.iter().position(|t| t == tab).unwrap_or(0);
                let baris1 = judul_now.get(idx).and_then(|r| r.first()).cloned().unwrap_or_default();
                if (info.kolom as usize) < n {
                    perlebar.push(json!({ "appendDimension": { "sheetId": info.id, "dimension": "COLUMNS", "length": n - info.kolom as usize } }));
                }
                let mut diisi = Vec::new();
                let mut beda = Vec::new();
                for (i, h) in kolom.iter().enumerate() {
                    let now = cell_str(baris1.get(i));
                    let sel = format!("{tab}!{}1", induk::huruf(i));
                    if now.is_empty() {
                        if *tab == "Master_Barang" && i == 3 {
                            tulis_rumus.push((sel, vec![vec![json!(RUMUS_STOK)]]));
                        } else {
                            tulis_raw.push((sel, vec![vec![json!(h)]]));
                        }
                        diisi.push(*h);
                    } else if *tab == "Master_Barang" && i == 12 && now == "Harga_Satuan" {
                        tulis_raw.push((sel, vec![vec![json!(h)]]));
                        diisi.push(*h);
                    } else if !now.eq_ignore_ascii_case(h) {
                        beda.push(format!("kolom {} berjudul \"{now}\", seharusnya \"{h}\"", induk::huruf(i)));
                    }
                }
                let (status, catatan) = if !beda.is_empty() {
                    ("perlu dicek", format!("Tidak diubah otomatis: {}.", beda.join("; ")))
                } else if !diisi.is_empty() {
                    ("diperbaiki", format!("Judul kolom ditambahkan: {}.", diisi.join(", ")))
                } else {
                    ("sudah benar", String::new())
                };
                laporan.push(json!({ "tab": tab, "status": status, "catatan": catatan }));
            }
        }
    }

    let ada_perubahan = !tab_baru.is_empty() || !perlebar.is_empty() || !tulis_raw.is_empty() || !tulis_rumus.is_empty();
    if !coba && ada_perubahan {
        let mut req = tab_baru;
        req.extend(perlebar);
        if !req.is_empty() {
            sheets.batch_update(req).await?;
        }
        sheets.update_values(tulis_raw).await?;
        sheets.update_values_mode(tulis_rumus, "USER_ENTERED").await?;
    }
    if coba {
        for l in laporan.iter_mut() {
            if l["status"] == "dibuat" {
                l["status"] = json!("belum ada");
            } else if l["status"] == "diperbaiki" {
                l["status"] = json!("perlu disiapkan");
            }
        }
    }
    Ok(json!({ "ok": true, "coba": coba, "berubah": ada_perubahan && !coba, "laporan": laporan }))
}

// ---------------------------------------------------------------------------
// Kunci Sheet (mode peringatan)
// ---------------------------------------------------------------------------

async fn kunci(sheets: &Sheets, pasang: Option<bool>) -> AppResult<Value> {
    let v = sheets.meta("sheets(properties(sheetId,title),protectedRanges(protectedRangeId,description))").await?;
    let mut milik_kita = Vec::new();
    let mut tab_template = Vec::new();
    for s in v.get("sheets").and_then(Value::as_array).cloned().unwrap_or_default() {
        let id = s.pointer("/properties/sheetId").and_then(Value::as_i64).unwrap_or(-1);
        let judul = s.pointer("/properties/title").and_then(Value::as_str).unwrap_or_default().to_string();
        if TEMPLATE.iter().any(|(t, _)| *t == judul) {
            tab_template.push((id, judul));
        }
        for p in s.get("protectedRanges").and_then(Value::as_array).cloned().unwrap_or_default() {
            if p.get("description").and_then(Value::as_str) == Some(DESKRIPSI_KUNCI) {
                if let Some(pid) = p.get("protectedRangeId").and_then(Value::as_i64) {
                    milik_kita.push((id, pid));
                }
            }
        }
    }
    let terkunci_sebelum = !milik_kita.is_empty();
    match pasang {
        None => Ok(json!({ "ok": true, "terkunci": terkunci_sebelum })),
        Some(true) => {
            let sudah: Vec<i64> = milik_kita.iter().map(|(s, _)| *s).collect();
            let req: Vec<Value> = tab_template
                .iter()
                .filter(|(id, _)| !sudah.contains(id))
                .map(|(id, _)| {
                    json!({ "addProtectedRange": { "protectedRange": {
                        "range": { "sheetId": id }, "description": DESKRIPSI_KUNCI, "warningOnly": true
                    } } })
                })
                .collect();
            let n = req.len();
            if n > 0 {
                sheets.batch_update(req).await?;
            }
            Ok(json!({ "ok": true, "terkunci": true, "ditambah": n }))
        }
        Some(false) => {
            let req: Vec<Value> = milik_kita.iter().map(|(_, pid)| json!({ "deleteProtectedRange": { "protectedRangeId": pid } })).collect();
            let n = req.len();
            if n > 0 {
                sheets.batch_update(req).await?;
            }
            Ok(json!({ "ok": true, "terkunci": false, "dilepas": n }))
        }
    }
}

// ---------------------------------------------------------------------------
// Impor hasil migrasi
// ---------------------------------------------------------------------------

struct BodyImpor {
    jenis: String,
    data: Vec>,
    coba: bool,
}

async fn impor(sheets: &Sheets, body: BodyImpor) -> AppResult<Value> {
    let j = Jenis::dari(&body.jenis)?;
    if body.data.is_empty() || body.data.len() > 2000 {
        return Err(AppError::bad_request("Isi file kosong atau terlalu banyak (maksimal 2000 baris sekali impor)."));
    }
    let tabs = daftar_tab(sheets).await?;
    let Some(asal) = tabs.iter().find(|t| t.judul == j.tab()) else {
        return Err(AppError::bad_request(format!("Tab {} belum ada. Tekan \"Periksa & siapkan database\" dulu.", j.tab())));
    };
    let range = format!("{}!A2:{}", j.tab(), induk::huruf(j.lebar() - 1));
    let ada = sheets.batch_get(&[&range], "FORMATTED_VALUE").await?.remove(0);
    let r = induk::rencana(j, &ada, &body.data, &sheets.cfg.access_key, true);
    let mut hasil = induk::laporan(&r);
    if body.coba || r.ditambah == 0 {
        hasil["coba"] = json!(body.coba);
        return Ok(hasil);
    }

    let (y, m, d) = restock::civil_from_serial(restock::now_serial());
    let dasar = format!("Cadangan_{y:04}{m:02}{d:02}_{}", j.tab());
    let mut nama = dasar.clone();
    let mut k = 2;
    while tabs.iter().any(|t| t.judul == nama) {
        nama = format!("{dasar}_{k}");
        k += 1;
    }
    sheets
        .batch_update(vec![json!({ "duplicateSheet": { "sourceSheetId": asal.id, "insertSheetIndex": tabs.len(), "newSheetName": nama } })])
        .await?;
    induk::terapkan(sheets, j, &r).await?;
    hasil["cadangan"] = json!(nama);
    hasil["coba"] = json!(false);
    Ok(hasil)
}

// ---------------------------------------------------------------------------
// Simpan batch modul SDM (Absensi & Jadwal)
// ---------------------------------------------------------------------------

async fn sdm_simpan(sheets: &Sheets, body: &Value) -> AppResult<Value> {
    let items = body
        .get("baris")
        .and_then(Value::as_array)
        .ok_or_else(|| AppError::bad_request("Data baris SDM tidak ditemukan."))?;

    let mut absensi = Vec::new();
    let mut jadwal = Vec::new();
    for item in items {
        let tipe = item.get("tipe").and_then(Value::as_str).unwrap_or("absensi");
        if tipe == "jadwal" {
            jadwal.push(item);
        } else {
            absensi.push(item);
        }
    }

    let mut ditambah = 0;

    if !absensi.is_empty() {
        let ada = sheets.batch_get(&["SDM_Absensi!A2:A"], "FORMATTED_VALUE").await.unwrap_or_default();
        let eksisting = existing_ids(ada.first().map(Vec::as_slice).unwrap_or(&[]));
        let mut nilai = Vec::new();
        for b in absensi {
            let id = b.get("id").and_then(Value::as_str).unwrap_or("").trim();
            if id.is_empty() || eksisting.contains(id) {
                continue;
            }
            let waktu = b.get("waktu").and_then(Value::as_str).unwrap_or("");
            let petugas = b.get("petugas").and_then(Value::as_str).unwrap_or("");
            let jenis = b.get("jenis").and_then(Value::as_str).unwrap_or("");
            let tanggal = b.get("tanggal").and_then(Value::as_str).unwrap_or("");
            nilai.push(vec![txt(id), datetime_cell(waktu), txt(petugas), txt(jenis), datetime_cell(tanggal)]);
        }
        ditambah += sheets.append("SDM_Absensi", nilai).await?;
    }

    if !jadwal.is_empty() {
        let ada = sheets.batch_get(&["SDM_Jadwal!A2:A"], "FORMATTED_VALUE").await.unwrap_or_default();
        let eksisting = existing_ids(ada.first().map(Vec::as_slice).unwrap_or(&[]));
        let mut nilai = Vec::new();
        for b in jadwal {
            let id = b.get("id").and_then(Value::as_str).unwrap_or("").trim();
            if id.is_empty() || eksisting.contains(id) {
                continue;
            }
            let minggu = b.get("minggu").and_then(Value::as_str).unwrap_or("");
            let petugas = b.get("petugas").and_then(Value::as_str).unwrap_or("");
            let hari = b.get("hari").and_then(Value::as_str).unwrap_or("");
            let shift = b.get("shift").and_then(Value::as_str).unwrap_or("");
            nilai.push(vec![txt(id), txt(minggu), txt(petugas), txt(hari), txt(shift)]);
        }
        ditambah += sheets.append("SDM_Jadwal", nilai).await?;
    }

    Ok(json!({ "ok": true, "ditambah": ditambah }))
}
