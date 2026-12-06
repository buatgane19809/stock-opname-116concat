//! Data induk (barang, petugas, pemasok) + template database.
//!
//! Semua di sini fungsi murni (tanpa akses jaringan) supaya mudah dites:
//! - `TEMPLATE`: daftar tab + judul kolom resmi.
//! - `hash_pin` / `pin_cocok`: PIN petugas disimpan sebagai hash, bukan angka asli.
//! - `rencana`: dari isi tab sekarang + daftar perubahan, hitung sel yang diubah dan baris baru.
//!   Data induk tidak pernah dihapus, hanya `Aktif = TIDAK`.

use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use crate::{AppError, AppResult, cell_num, cell_str};

/// Tab dan judul kolom template (urutan = posisi kolom A, B, C, ...).
pub const TEMPLATE: &[(&str, &[&str])] = &[
    (
        "Master_Barang",
        &[
            "SKU", "Nama_Barang", "Satuan", "Stok_Sistem", "Kategori", "Stok_Awal", "Batas_Min", "Aktif", "Satuan_2", "Isi_Satuan_2",
            "Satuan_3", "Isi_Satuan_3", "Harga_Beli",
        ],
    ),
    ("Log_SO", &["Timestamp", "Petugas", "SKU", "Nama_Barang", "Qty_Fisik", "Lokasi_Rak", "Satuan", "Stok_Sistem", "Selisih", "Catatan", "ID_Entri"]),
    (
        "Barang_Masuk",
        &[
            "Timestamp", "Tanggal", "No_Dokumen", "Petugas", "SKU", "Nama_Barang", "Satuan", "Qty", "Diterima_Dari", "Keterangan", "Catatan_Item",
            "ID_Entri", "Tujuan_Ref",
        ],
    ),
    (
        "Barang_Keluar",
        &[
            "Timestamp", "Tanggal", "No_Dokumen", "Petugas", "SKU", "Nama_Barang", "Satuan", "Qty", "Dikirim_Ke", "Keterangan", "Catatan_Item",
            "ID_Entri", "Tujuan_Ref",
        ],
    ),
    (
        "Order_Gudang",
        &[
            "Timestamp", "Tanggal", "No_Dokumen", "Petugas", "SKU", "Nama_Barang", "Satuan", "Qty", "Supplier_Tujuan", "Keterangan", "Catatan_Item",
            "ID_Entri", "Tujuan_Ref",
        ],
    ),
    ("Petugas", &["Nama", "PIN", "Aktif"]),
    ("Supplier", &["Nama", "No_WA", "Keterangan", "Aktif"]),
    ("Pengaturan", &["Kunci", "Nilai"]),
    ("Log_Hapus", &["Waktu_Hapus", "Petugas", "Tab", "ID_Entri", "Alasan", "Isi_Data"]),
];

/// Rumus Stok_Sistem di Master_Barang!D1 (satu rumus untuk seluruh kolom).
pub const RUMUS_STOK: &str = "={\"Stok_Sistem\";ARRAYFORMULA(IF(B2:B=\"\";\"\";F2:F+SUMIF(Barang_Masuk!F:F;B2:B;Barang_Masuk!H:H)-SUMIF(Barang_Keluar!F:F;B2:B;Barang_Keluar!H:H)))}";

/// Huruf kolom dari indeks 0-based (0 = A, 25 = Z, 26 = AA).
pub fn huruf(mut i: usize) -> String {
    let mut s = Vec::new();
    loop {
        s.push(b'A' + (i % 26) as u8);
        if i < 26 {
            break;
        }
        i = i / 26 - 1;
    }
    s.reverse();
    String::from_utf8(s).unwrap_or_default()
}

// ---------------------------------------------------------------------------
// PIN
// ---------------------------------------------------------------------------

const AWALAN_HASH: &str = "h1:";

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// Hash PIN: sha256(kunci_akses | NAMA | pin). Disimpan dengan awalan "h1:".
pub fn hash_pin(kunci: &str, nama: &str, pin: &str) -> String {
    let mut h = Sha256::new();
    h.update(kunci.as_bytes());
    h.update(b"|");
    h.update(nama.trim().to_uppercase().as_bytes());
    h.update(b"|");
    h.update(pin.trim().as_bytes());
    format!("{AWALAN_HASH}{}", hex(&h.finalize()))
}

pub fn sudah_hash(simpanan: &str) -> bool {
    simpanan.starts_with(AWALAN_HASH)
}

/// Cocokkan PIN. Mendukung PIN lama (angka biasa) supaya Sheet lama tetap bisa login;
/// login.rs lalu menggantinya dengan hash.
pub fn pin_cocok(simpanan: &str, kunci: &str, nama: &str, pin: &str) -> bool {
    let pin = pin.trim();
    if pin.is_empty() {
        return false;
    }
    if sudah_hash(simpanan) {
        hash_pin(kunci, nama, pin) == simpanan
    } else {
        !simpanan.is_empty() && simpanan.trim() == pin
    }
}

pub fn pin_valid(pin: &str) -> bool {
    (4..=8).contains(&pin.len()) && pin.chars().all(|c| c.is_ascii_digit())
}

// ---------------------------------------------------------------------------
// Jenis data induk
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Jenis {
    Barang,
    Petugas,
    Pemasok,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Tipe {
    Teks,
    Angka,
    Aktif,
    Pin,
    Wa,
}

impl Jenis {
    pub fn dari(s: &str) -> AppResult<Self> {
        match s.trim().to_lowercase().as_str() {
            "barang" => Ok(Self::Barang),
            "petugas" => Ok(Self::Petugas),
            "pemasok" | "supplier" => Ok(Self::Pemasok),
            j => Err(AppError::bad_request(format!("Jenis data tidak dikenal: {j}"))),
        }
    }
    pub fn tab(self) -> &'static str {
        match self {
            Self::Barang => "Master_Barang",
            Self::Petugas => "Petugas",
            Self::Pemasok => "Supplier",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Self::Barang => "barang",
            Self::Petugas => "petugas",
            Self::Pemasok => "pemasok",
        }
    }
    /// Kolom terakhir yang dibaca (huruf).
    pub fn lebar(self) -> usize {
        match self {
            Self::Barang => 13,
            Self::Petugas => 3,
            Self::Pemasok => 4,
        }
    }
    /// (nama field di JSON, indeks kolom, tipe). Kolom D Master_Barang (rumus) sengaja tidak ada.
    fn kolom(self) -> &'static [(&'static str, usize, Tipe)] {
        use Tipe::*;
        match self {
            Self::Barang => &[
                ("sku", 0, Teks),
                ("nama", 1, Teks),
                ("satuan", 2, Teks),
                ("kategori", 4, Teks),
                ("stokAwal", 5, Angka),
                ("min", 6, Angka),
                ("aktif", 7, Aktif),
                ("satuan2", 8, Teks),
                ("isi2", 9, Angka),
                ("satuan3", 10, Teks),
                ("isi3", 11, Angka),
                ("hargaBeli", 12, Angka),
            ],
            Self::Petugas => &[("nama", 0, Teks), ("pin", 1, Pin), ("aktif", 2, Aktif)],
            Self::Pemasok => &[("nama", 0, Teks), ("wa", 1, Wa), ("ket", 2, Teks), ("aktif", 3, Aktif)],
        }
    }
    fn field_kunci(self) -> &'static str {
        match self {
            Self::Barang => "sku",
            _ => "nama",
        }
    }
    fn aktif_col(self) -> usize {
        match self {
            Self::Barang => 7,
            Self::Petugas => 2,
            Self::Pemasok => 3,
        }
    }
}

pub fn aktif(v: Option<&Value>) -> bool {
    let s = cell_str(v).to_uppercase();
    !matches!(s.as_str(), "TIDAK" | "NONAKTIF" | "NON AKTIF" | "NO" | "N" | "FALSE" | "0")
}

/// Ubah baris Sheet jadi objek JSON untuk halaman Data Induk. PIN tidak pernah dikirim.
pub fn ke_json(j: Jenis, r: &[Value]) -> Value {
    let mut m = Map::new();
    for &(f, i, t) in j.kolom() {
        let v = match t {
            Tipe::Angka => cell_num(r.get(i)).map(crate::num).unwrap_or(Value::Null),
            Tipe::Aktif => Value::Bool(aktif(r.get(i))),
            Tipe::Pin => continue,
            _ => Value::String(cell_str(r.get(i))),
        };
        m.insert(f.into(), v);
    }
    if j == Jenis::Barang {
        m.insert("stok".into(), cell_num(r.get(3)).map(crate::num).unwrap_or(Value::Null));
    }
    if j == Jenis::Petugas {
        m.insert("adaPin".into(), Value::Bool(!cell_str(r.get(1)).is_empty()));
    }
    Value::Object(m)
}

// ---------------------------------------------------------------------------
// Rencana perubahan
// ---------------------------------------------------------------------------

#[derive(Debug, Default)]
pub struct Rencana {
    /// (nomor baris Sheet 1-based, indeks kolom, nilai) untuk baris yang sudah ada.
    pub sel: Vec<(usize, usize, Value)>,
    /// Baris baru: (indeks kolom, nilai) per baris.
    pub baru: Vec<Vec<(usize, Value)>>,
    pub diubah: usize,
    pub ditambah: usize,
    /// Laporan per baris yang dilewati: (kunci, alasan).
    pub dilewati: Vec<(String, String)>,
}

fn norm(s: &str) -> String {
    s.trim().to_uppercase()
}

fn teks_dari(v: &Value) -> Option<String> {
    match v {
        Value::Null => None,
        Value::String(s) => Some(s.trim().to_string()),
        Value::Number(_) | Value::Bool(_) => Some(cell_str(Some(v))),
        _ => None,
    }
}

fn wa_bersih(s: &str) -> String {
    let d: String = s.chars().filter(|c| c.is_ascii_digit()).collect();
    if let Some(r) = d.strip_prefix('0') { format!("62{r}") } else { d }
}

/// Nilai sel siap tulis (mode RAW: teks disimpan apa adanya, angka sebagai angka).
fn nilai(t: Tipe, v: &Value, kunci: &str, nama: &str) -> Result<Option<Value>, String> {
    Ok(match t {
        Tipe::Teks => teks_dari(v).map(Value::String),
        Tipe::Wa => teks_dari(v).map(|s| Value::String(wa_bersih(&s))),
        Tipe::Angka => match v {
            Value::Null => None,
            Value::String(s) if s.trim().is_empty() => Some(Value::String(String::new())),
            _ => {
                let n = cell_num(Some(v)).ok_or_else(|| format!("bukan angka: {}", cell_str(Some(v))))?;
                if n < 0.0 {
                    return Err("angka tidak boleh minus".into());
                }
                Some(crate::num(n))
            }
        },
        Tipe::Aktif => match v {
            Value::Null => None,
            Value::Bool(b) => Some(Value::String(if *b { "YA" } else { "TIDAK" }.into())),
            _ => Some(Value::String(if aktif(Some(v)) { "YA" } else { "TIDAK" }.into())),
        },
        Tipe::Pin => match teks_dari(v) {
            None => None,
            Some(p) if p.is_empty() => None,
            Some(p) if sudah_hash(&p) => Some(Value::String(p)), // dari impor Sheet yang sudah di-hash
            Some(p) => {
                if !pin_valid(&p) {
                    return Err("PIN harus 4–8 angka".into());
                }
                Some(Value::String(hash_pin(kunci, nama, &p)))
            }
        },
    })
}

/// Hitung perubahan. `lewati_ada` = true untuk impor (kunci yang sudah ada dilewati, tidak ditimpa).
/// `ada` = isi tab mulai baris 2 (indeks 0 = baris 2).
pub fn rencana(j: Jenis, ada: &[Vec<Value>], perubahan: &[Map<String, Value>], kunci_akses: &str, lewati_ada: bool) -> Rencana {
    let mut r = Rencana::default();
    let fk = j.field_kunci();
    let mut indeks: std::collections::HashMap<String, usize> =
        ada.iter().enumerate().filter_map(|(i, row)| {
            let k = norm(&cell_str(row.first()));
            (!k.is_empty()).then_some((k, i))
        }).collect();
    let mut dipakai_batch = std::collections::HashSet::new();

    for p in perubahan {
        let kunci = p.get(fk).and_then(teks_dari).unwrap_or_default();
        let kunci_lama = p.get("kunciLama").and_then(teks_dari).filter(|s| !s.is_empty());
        let label = if kunci.is_empty() { "(kosong)".to_string() } else { kunci.clone() };
        if kunci.is_empty() {
            r.dilewati.push((label, format!("{} wajib diisi", if fk == "sku" { "Kode barang (SKU)" } else { "Nama" })));
            continue;
        }
        if !dipakai_batch.insert(norm(&kunci)) {
            r.dilewati.push((label, "ganda di daftar yang dikirim".into()));
            continue;
        }
        let cari = norm(kunci_lama.as_deref().unwrap_or(&kunci));
        let baris = indeks.get(&cari).copied();

        // Ganti kunci (mis. SKU diganti): kunci baru tidak boleh sudah dipakai baris lain.
        if let (Some(_), Some(b)) = (&kunci_lama, baris) {
            if let Some(&lain) = indeks.get(&norm(&kunci)) {
                if lain != b {
                    r.dilewati.push((label, "kode/nama baru sudah dipakai".into()));
                    continue;
                }
            }
        }
        if baris.is_some() && lewati_ada {
            r.dilewati.push((label, "sudah ada, dilewati".into()));
            continue;
        }
        let nama_pin = match j {
            Jenis::Petugas => kunci.clone(),
            _ => String::new(),
        };

        // Nama petugas diganti padahal PIN tersimpan sebagai hash: hash lama ikut nama lama, jadi PIN baru wajib.
        if j == Jenis::Petugas && kunci_lama.as_deref().is_some_and(|l| norm(l) != norm(&kunci)) {
            let pin_baru = p.get("pin").and_then(teks_dari).unwrap_or_default();
            if pin_baru.is_empty() {
                if let Some(b) = baris {
                    if sudah_hash(&cell_str(ada[b].get(1))) {
                        r.dilewati.push((label, "ganti nama petugas wajib isi PIN baru".into()));
                        continue;
                    }
                }
            }
        }

        let mut isi: Vec<(usize, Value)> = Vec::new();
        let mut galat = None;
        for &(f, col, t) in j.kolom() {
            let Some(v) = p.get(f) else { continue };
            match nilai(t, v, kunci_akses, &nama_pin) {
                Ok(Some(x)) => isi.push((col, x)),
                Ok(None) => {}
                Err(e) => {
                    galat = Some(format!("{f}: {e}"));
                    break;
                }
            }
        }
        if let Some(e) = galat {
            r.dilewati.push((label, e));
            continue;
        }

        match baris {
            Some(b) => {
                let row_no = b + 2;
                let lama = &ada[b];
                let mut berubah = false;
                for (col, v) in isi {
                    // Kunci hanya diganti lewat kunciLama (huruf besar/kecil beda tidak dianggap ganti).
                    if col == 0 && kunci_lama.is_none() {
                        continue;
                    }
                    let beda = match &v {
                        Value::Number(n) => cell_num(lama.get(col)) != n.as_f64(),
                        _ => cell_str(lama.get(col)) != cell_str(Some(&v)),
                    };
                    if beda {
                        r.sel.push((row_no, col, v));
                        berubah = true;
                    }
                }
                if berubah {
                    r.diubah += 1;
                }
                if let Some(l) = &kunci_lama {
                    indeks.remove(&norm(l));
                    indeks.insert(norm(&kunci), b);
                }
            }
            None => {
                // Baris baru: wajib lengkap.
                let wajib: &[&str] = match j {
                    Jenis::Barang => &["nama", "satuan"],
                    Jenis::Petugas => &["pin"],
                    Jenis::Pemasok => &[],
                };
                if let Some(k) = wajib.iter().find(|k| p.get(**k).and_then(teks_dari).unwrap_or_default().is_empty()) {
                    r.dilewati.push((label, format!("{k} wajib diisi untuk data baru")));
                    continue;
                }
                if !isi.iter().any(|(c, _)| *c == j.aktif_col()) {
                    isi.push((j.aktif_col(), Value::String("YA".into())));
                }
                isi.sort_by_key(|(c, _)| *c);
                r.baru.push(isi);
                r.ditambah += 1;
            }
        }
    }
    r
}

#[cfg(test)]
mod tes {
    use super::*;
    use serde_json::json;

    fn m(v: Value) -> Map<String, Value> {
        v.as_object().cloned().unwrap()
    }

    #[test]
    fn huruf_kolom() {
        assert_eq!(huruf(0), "A");
        assert_eq!(huruf(12), "M");
        assert_eq!(huruf(25), "Z");
        assert_eq!(huruf(26), "AA");
    }

    #[test]
    fn pin_hash_dan_lama() {
        let h = hash_pin("k", "andi", "1234");
        assert!(h.starts_with("h1:") && h.len() == 3 + 64);
        assert!(pin_cocok(&h, "k", "ANDI", "1234"));
        assert!(!pin_cocok(&h, "k", "ANDI", "1235"));
        assert!(!pin_cocok(&h, "lain", "ANDI", "1234"));
        assert!(pin_cocok("0123", "k", "ANDI", "0123"));
        assert!(!pin_cocok("", "k", "ANDI", ""));
    }

    #[test]
    fn barang_tidak_menyentuh_kolom_d() {
        let ada = vec![vec![json!("S01"), json!("Susu"), json!("ml"), json!(500), json!("SUSU"), json!(100), json!(10), json!("YA")]];
        let r = rencana(
            Jenis::Barang,
            &ada,
            &[m(json!({"sku":"S01","nama":"Susu UHT","stok":999,"hargaBeli":"20"})), m(json!({"sku":"S02","nama":"Gula","satuan":"gr"}))],
            "k",
            false,
        );
        assert_eq!(r.diubah, 1);
        assert_eq!(r.ditambah, 1);
        assert!(r.sel.iter().all(|(_, c, _)| *c != 3));
        assert!(r.sel.iter().any(|(row, c, v)| *row == 2 && *c == 1 && v == "Susu UHT"));
        assert!(r.sel.iter().any(|(_, c, v)| *c == 12 && v.as_f64() == Some(20.0)));
        assert!(r.baru[0].iter().all(|(c, _)| *c != 3));
        assert!(r.baru[0].iter().any(|(c, v)| *c == 7 && v == "YA"));
    }

    #[test]
    fn nonaktif_dan_impor_lewati_ganda() {
        let ada = vec![vec![json!("S01"), json!("Susu"), json!("ml")]];
        let r = rencana(Jenis::Barang, &ada, &[m(json!({"sku":"s01","aktif":false}))], "k", false);
        assert_eq!(r.sel, vec![(2, 7, json!("TIDAK"))]);
        let r = rencana(
            Jenis::Barang,
            &ada,
            &[m(json!({"sku":"S01","nama":"x","satuan":"y"})), m(json!({"sku":"S9","nama":"a","satuan":"b"})), m(json!({"sku":"s9","nama":"a","satuan":"b"}))],
            "k",
            true,
        );
        assert_eq!(r.ditambah, 1);
        assert_eq!(r.dilewati.len(), 2);
    }

    #[test]
    fn petugas_pin_di_hash_dan_wajib_valid() {
        let r = rencana(Jenis::Petugas, &[], &[m(json!({"nama":"Rina","pin":"0123"})), m(json!({"nama":"Budi","pin":"12"}))], "k", false);
        assert_eq!(r.ditambah, 1);
        let pin = r.baru[0].iter().find(|(c, _)| *c == 1).unwrap().1.as_str().unwrap().to_string();
        assert!(pin_cocok(&pin, "k", "RINA", "0123"));
        assert_eq!(r.dilewati[0].0, "Budi");
    }

    #[test]
    fn pemasok_wa_dirapikan() {
        let r = rencana(Jenis::Pemasok, &[], &[m(json!({"nama":"CV A","wa":"0812-3456"}))], "k", false);
        assert!(r.baru[0].iter().any(|(c, v)| *c == 1 && v == "628123456"));
    }

    #[test]
    fn ganti_sku_bentrok_ditolak() {
        let ada = vec![vec![json!("A")], vec![json!("B")]];
        let r = rencana(Jenis::Barang, &ada, &[m(json!({"kunciLama":"A","sku":"B"}))], "k", false);
        assert_eq!(r.dilewati.len(), 1);
        let r = rencana(Jenis::Barang, &ada, &[m(json!({"kunciLama":"A","sku":"C"}))], "k", false);
        assert_eq!(r.sel, vec![(2, 0, json!("C"))]);
    }
}

// ---------------------------------------------------------------------------
// Menulis rencana ke Google Sheet (dipakai /api/induk/batch dan /api/impor/batch)
// ---------------------------------------------------------------------------

fn baris_penuh(j: Jenis, isi: &[(usize, Value)]) -> Vec<Value> {
    let mut row = vec![Value::String(String::new()); j.lebar()];
    for (c, v) in isi {
        if *c < row.len() {
            row[*c] = v.clone();
        }
    }
    row
}

/// Nomor baris awal dari range hasil append, mis. "Master_Barang!A15:C17" -> 15.
pub fn baris_awal(range: &str) -> Option<usize> {
    let sel = range.rsplit('!').next()?.split(':').next()?;
    sel.trim_start_matches(|c: char| c.is_ascii_alphabetic()).parse().ok()
}

/// Tambah kolom kalau tab masih lebih sempit dari template (mis. Sheet lama: Supplier hanya A:C).
pub async fn pastikan_kolom(sheets: &crate::Sheets, tab: &str, n: usize) -> AppResult<()> {
    let v = sheets.meta("sheets.properties(sheetId,title,gridProperties.columnCount)").await?;
    let info = v.get("sheets").and_then(Value::as_array).and_then(|a| {
        a.iter().find_map(|s| {
            let p = s.get("properties")?;
            (p.get("title")?.as_str()? == tab).then(|| (p.get("sheetId").and_then(Value::as_i64), p.pointer("/gridProperties/columnCount").and_then(Value::as_i64)))
        })
    });
    if let Some((Some(id), Some(kolom))) = info {
        if (kolom as usize) < n {
            sheets
                .batch_update(vec![serde_json::json!({ "appendDimension": { "sheetId": id, "dimension": "COLUMNS", "length": n - kolom as usize } })])
                .await?;
        }
    }
    Ok(())
}

pub async fn terapkan(sheets: &crate::Sheets, j: Jenis, r: &Rencana) -> AppResult<()> {
    let tab = j.tab();
    if r.sel.is_empty() && r.baru.is_empty() {
        return Ok(());
    }
    pastikan_kolom(sheets, tab, j.lebar()).await?;
    // 1) Ubah sel baris lama (1 request untuk semua sel).
    let data: Vec<(String, Vec<Vec<Value>>)> = r
        .sel
        .iter()
        .filter(|(_, c, _)| !(j == Jenis::Barang && *c == 3))
        .map(|(row, c, v)| (format!("{tab}!{}{row}", huruf(*c)), vec![vec![v.clone()]]))
        .collect();
    sheets.update_values(data).await?;

    // 2) Baris baru.
    if r.baru.is_empty() {
        return Ok(());
    }
    let rows: Vec<Vec<Value>> = r.baru.iter().map(|isi| baris_penuh(j, isi)).collect();
    if j == Jenis::Barang {
        // Kolom D (Stok_Sistem) berisi rumus: tulis A:C dulu, lalu E:M, supaya D tidak tersentuh.
        let ac: Vec<Vec<Value>> = rows.iter().map(|r| r[0..3].to_vec()).collect();
        let em: Vec<Vec<Value>> = rows.iter().map(|r| r[4..13].to_vec()).collect();
        let range = sheets.append_raw(&format!("{tab}!A1:C1"), ac).await?;
        let awal = baris_awal(&range).ok_or_else(|| AppError::server(format!("Gagal membaca posisi baris baru ({range}).")))?;
        let akhir = awal + em.len() - 1;
        sheets.update_values(vec![(format!("{tab}!E{awal}:M{akhir}"), em)]).await?;
    } else {
        sheets.append_raw(&format!("{tab}!A1"), rows).await?;
    }
    Ok(())
}

pub fn laporan(r: &Rencana) -> Value {
    serde_json::json!({
        "ok": true,
        "diubah": r.diubah,
        "ditambah": r.ditambah,
        "dilewati": r.dilewati.iter().map(|(k, a)| serde_json::json!({ "kunci": k, "alasan": a })).collect::<Vec<_>>(),
    })
}

#[cfg(test)]
mod tes_baris {
    #[test]
    fn baris_awal_range() {
        assert_eq!(super::baris_awal("Master_Barang!A15:C17"), Some(15));
        assert_eq!(super::baris_awal("'Petugas'!A4:C4"), Some(4));
        assert_eq!(super::baris_awal("x"), None);
    }
}
