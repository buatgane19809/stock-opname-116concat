//! Hitung isi Dashboard dari data mentah Sheet (dipanggil api/dashboard.rs).
//! Semua dihitung di server dalam 1x baca Google, HP hanya menampilkan.

use serde_json::{Value, json};
use std::collections::{BTreeMap, HashMap};

use crate::restock::{compute as restock_compute, parse_when, ymd};
use crate::{cell_num, cell_str};

pub struct Input<'a> {
    pub master: &'a [Vec<Value>],   // Master_Barang!A2:M
    pub log_so: &'a [Vec<Value>],   // Log_SO!A2:K
    pub masuk: &'a [Vec<Value>],    // Barang_Masuk!A2:M
    pub keluar: &'a [Vec<Value>],   // Barang_Keluar!A2:M
    pub order: &'a [Vec<Value>],    // Order_Gudang!A2:M
    pub lead: f64,
    pub hari_stok: f64,
    pub hari: f64, // periode laporan (hari ke belakang)
    pub now: f64,
}

pub const TUJUAN: [(&str, &str); 6] = [
    ("DIJUAL", "Dijual"),
    ("DIPAKAI", "Dipakai outlet / bar"),
    ("RETUR", "Retur ke supplier"),
    ("RUSAK", "Rusak / expired"),
    ("TRANSFER", "Transfer ke outlet lain"),
    ("LAINNYA", "Lainnya"),
];

fn n_docs(v: &[Tx], day: f64) -> usize {
    let mut d: Vec<&str> = v.iter().filter(|t| t.t.floor() == day).map(|t| t.doc.as_str()).collect();
    d.sort();
    d.dedup();
    d.len()
}

fn r2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0 + 0.0
}

fn key(sku: &str, nama: &str) -> String {
    if sku.is_empty() { format!("n:{}", nama.to_lowercase()) } else { format!("s:{}", sku.to_lowercase()) }
}

struct Item {
    sku: String,
    nama: String,
    satuan: String,
    kategori: String,
    stok: Option<f64>,
    harga: Option<f64>,
}

struct Tx {
    t: f64,
    no: String,
    doc: String,
    petugas: String,
    item: Option<usize>,
    nama: String,
    satuan: String,
    qty: f64,
    pihak: String,
    catatan: String,
    tujuan_ref: String,
    tanggal: String,
}

fn parse_tx(rows: &[Vec<Value>], find: &dyn Fn(&str, &str) -> Option<usize>) -> Vec<Tx> {
    let mut out = Vec::new();
    for r in rows {
        let Some(t) = parse_when(r.first()) else { continue };
        let nama = cell_str(r.get(5));
        let sku = cell_str(r.get(4));
        let id = cell_str(r.get(11));
        let doc = match id.rsplit_once('-') {
            Some((d, n)) if n.chars().all(|c| c.is_ascii_digit()) => d.to_string(),
            _ => id.clone(),
        };
        out.push(Tx {
            t,
            no: cell_str(r.get(2)),
            doc,
            petugas: cell_str(r.get(3)),
            item: find(&sku, &nama),
            nama,
            satuan: cell_str(r.get(6)),
            qty: cell_num(r.get(7)).unwrap_or(0.0),
            pihak: cell_str(r.get(8)),
            catatan: cell_str(r.get(10)),
            tujuan_ref: cell_str(r.get(12)).to_uppercase(),
            tanggal: parse_when(r.get(1)).map(ymd).unwrap_or_default(),
        });
    }
    out
}

fn tujuan_of(tx: &Tx) -> &'static str {
    let t = tx.tujuan_ref.as_str();
    TUJUAN.iter().find(|(k, _)| *k == t).map(|(k, _)| *k).unwrap_or(if t.is_empty() { "TRANSFER" } else { "LAINNYA" })
}

fn rupiah(x: f64) -> String {
    let n = x.round() as i64;
    let s = n.abs().to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push('.');
        }
        out.push(c);
    }
    format!("{}Rp{}", if n < 0 { "-" } else { "" }, out)
}

fn fmt(x: f64) -> String {
    let v = r2(x);
    if v.fract() == 0.0 { format!("{}", v as i64) } else { format!("{v}").replace('.', ",") }
}

fn list3(names: &[String]) -> String {
    let mut s = names.iter().take(3).cloned().collect::<Vec<_>>().join(", ");
    if names.len() > 3 {
        s.push_str(&format!(" +{} lagi", names.len() - 3));
    }
    s
}

pub fn compute(inp: &Input) -> Value {
    // ---- Master ----
    let mut items: Vec<Item> = Vec::new();
    let mut by_key: HashMap<String, usize> = HashMap::new();
    let mut by_nama: HashMap<String, usize> = HashMap::new();
    for r in inp.master {
        let sku = cell_str(r.first());
        let nama = cell_str(r.get(1));
        if sku.is_empty() && nama.is_empty() {
            continue;
        }
        let aktif = cell_str(r.get(7)).to_uppercase();
        if matches!(aktif.as_str(), "TIDAK" | "NONAKTIF" | "NON AKTIF" | "NO" | "N" | "FALSE" | "0") {
            continue;
        }
        let nama = if nama.is_empty() { sku.clone() } else { nama };
        let i = items.len();
        by_key.insert(key(&sku, &nama), i);
        by_nama.insert(nama.to_lowercase(), i);
        items.push(Item {
            sku,
            nama,
            satuan: cell_str(r.get(2)),
            kategori: cell_str(r.get(4)),
            stok: cell_num(r.get(3)),
            harga: cell_num(r.get(12)).filter(|h| *h > 0.0),
        });
    }
    let find = |sku: &str, nama: &str| -> Option<usize> {
        if !sku.is_empty() {
            if let Some(i) = by_key.get(&key(sku, "")) {
                return Some(*i);
            }
        }
        by_nama.get(&nama.to_lowercase()).copied()
    };
    let has_harga = items.iter().any(|i| i.harga.is_some());
    let now = inp.now;
    let from = now - inp.hari;
    let today = now.floor();

    // ---- Restock (pakai perhitungan yang sama dengan halaman Minta) ----
    let rs = restock_compute(inp.master, inp.log_so, inp.masuk, inp.keluar, inp.lead, inp.hari_stok, now);
    let mut rs_by: HashMap<String, Value> = HashMap::new();
    for r in &rs {
        let k = key(r["sku"].as_str().unwrap_or(""), r["nama"].as_str().unwrap_or(""));
        rs_by.insert(k, r.clone());
    }

    // ---- Stock opname: per barang per hari ----
    struct SoDay {
        qty: f64,
        sistem: Option<f64>,
        t: f64,
    }
    let mut so: Vec<BTreeMap<i64, SoDay>> = (0..items.len()).map(|_| BTreeMap::new()).collect();
    let mut so_sessions: BTreeMap<i64, Vec<(String, String, f64, String, String, String)>> = BTreeMap::new(); // hari -> entri
    let mut so_count_pic: HashMap<String, usize> = HashMap::new();
    for r in inp.log_so {
        let Some(t) = parse_when(r.first()) else { continue };
        let petugas = cell_str(r.get(1));
        let nama = cell_str(r.get(3));
        let qty = cell_num(r.get(4)).unwrap_or(0.0);
        so_sessions.entry(t.floor() as i64).or_default().push((
            cell_str(r.get(10)),
            nama.clone(),
            qty,
            cell_str(r.get(6)),
            cell_str(r.get(5)),
            petugas.clone(),
        ));
        if t >= from {
            *so_count_pic.entry(petugas).or_default() += 1;
        }
        let Some(i) = find(&cell_str(r.get(2)), &nama) else { continue };
        let e = so[i].entry(t.floor() as i64).or_insert(SoDay { qty: 0.0, sistem: cell_num(r.get(7)), t });
        e.qty += qty;
        e.t = e.t.max(t);
        if e.sistem.is_none() {
            e.sistem = cell_num(r.get(7));
        }
    }

    // ---- Transaksi ----
    let masuk = parse_tx(inp.masuk, &find);
    let keluar = parse_tx(inp.keluar, &find);
    let order = parse_tx(inp.order, &find);
    let in_p = |t: &Tx| t.t >= from && t.t <= now + 1.0;

    // ---- Tabel monitoring per barang ----
    let mut rows_out = Vec::new();
    let (mut sel_kurang, mut sel_lebih, mut nilai_kurang, mut nilai_stok) = (0usize, 0usize, 0.0f64, 0.0f64);
    let mut kurang_list: Vec<(f64, String, f64, String)> = Vec::new(); // (nilai/abs, nama, selisih, satuan)
    let mut diam: Vec<String> = Vec::new();
    for (i, it) in items.iter().enumerate() {
        let last = so[i].iter().next_back();
        let (fisik, tgl_so, selisih) = match last {
            Some((_, d)) => (Some(d.qty), Some(ymd(d.t)), d.sistem.map(|s| r2(d.qty - s))),
            None => (None, None, None),
        };
        let status_so = match (fisik, selisih) {
            (None, _) => "BELUM",
            (_, Some(s)) if s < -1e-9 => "KURANG",
            (_, Some(s)) if s > 1e-9 => "LEBIH",
            _ => "SESUAI",
        };
        if status_so == "KURANG" {
            sel_kurang += 1;
            let s = selisih.unwrap_or(0.0);
            let nilai = it.harga.map(|h| -s * h);
            nilai_kurang += nilai.unwrap_or(0.0);
            kurang_list.push((nilai.unwrap_or(-s), it.nama.clone(), s, it.satuan.clone()));
        }
        if status_so == "LEBIH" {
            sel_lebih += 1;
        }
        let rsv = rs_by.get(&key(&it.sku, &it.nama)).cloned().unwrap_or(Value::Null);
        let stok_now = rsv.get("stok").and_then(|v| v.as_f64()).or(it.stok);
        if let (Some(h), Some(s)) = (it.harga, stok_now) {
            nilai_stok += h * s.max(0.0);
        }
        let mv_masuk: f64 = masuk.iter().filter(|t| t.item == Some(i) && in_p(t)).map(|t| t.qty).sum();
        let mv_keluar: f64 = keluar.iter().filter(|t| t.item == Some(i) && in_p(t)).map(|t| t.qty).sum();
        let last_move = masuk
            .iter()
            .chain(keluar.iter())
            .filter(|t| t.item == Some(i))
            .map(|t| t.t)
            .chain(so[i].values().map(|d| d.t))
            .fold(f64::MIN, f64::max);
        let pakai = rsv.get("pakaiPerHari").and_then(|v| v.as_f64());
        if stok_now.unwrap_or(0.0) > 0.0 && mv_masuk == 0.0 && mv_keluar == 0.0 && pakai.unwrap_or(0.0) <= 0.0 {
            diam.push(it.nama.clone());
        }
        rows_out.push(json!({
            "sku": it.sku, "nama": it.nama, "satuan": it.satuan, "kategori": it.kategori,
            "stokSistem": it.stok, "fisik": fisik, "tglSO": tgl_so, "selisih": selisih, "statusSO": status_so,
            "stokKini": stok_now.map(r2),
            "restock": rsv.get("status").cloned().unwrap_or(json!("KURANG_DATA")),
            "pakaiPerHari": pakai, "habisDalam": rsv.get("habisDalam").cloned().unwrap_or(Value::Null),
            "tanggalPesan": rsv.get("tanggalPesan").cloned().unwrap_or(Value::Null),
            "saranQty": rsv.get("saranQty").cloned().unwrap_or(json!(0)),
            "harga": it.harga,
            "nilaiSelisih": match (it.harga, selisih) { (Some(h), Some(s)) => json!(r2(h * s)), _ => Value::Null },
            "masuk": r2(mv_masuk), "keluar": r2(mv_keluar),
            "terakhirGerak": if last_move > f64::MIN { json!(ymd(last_move)) } else { Value::Null },
        }));
    }

    // ---- Sesi stock opname: akurasi ----
    let mut sesi = Vec::new();
    for (&day, _) in so_sessions.iter().rev().take(8) {
        let (mut n, mut ok) = (0usize, 0usize);
        for days in &so {
            if let Some(d) = days.get(&day) {
                if let Some(s) = d.sistem {
                    n += 1;
                    if (d.qty - s).abs() < 1e-9 {
                        ok += 1;
                    }
                }
            }
        }
        let entri = so_sessions.get(&day).map(|v| v.len()).unwrap_or(0);
        sesi.push(json!({ "tanggal": ymd(day as f64), "dihitung": n, "sesuai": ok, "entri": entri,
            "akurasi": if n > 0 { json!(r2(ok as f64 * 100.0 / n as f64)) } else { Value::Null } }));
    }
    sesi.reverse();
    let akurasi = sesi.last().and_then(|s| s["akurasi"].as_f64());
    let akurasi_prev = if sesi.len() >= 2 { sesi[sesi.len() - 2]["akurasi"].as_f64() } else { None };

    // ---- KPI transaksi ----
    let docs_in = |v: &[Tx]| {
        let mut s: Vec<&str> = v.iter().filter(|t| in_p(t)).map(|t| t.doc.as_str()).collect();
        s.sort();
        s.dedup();
        s.len()
    };
    let masuk_qty: f64 = masuk.iter().filter(|t| in_p(t)).map(|t| t.qty).sum();
    let keluar_qty: f64 = keluar.iter().filter(|t| in_p(t)).map(|t| t.qty).sum();

    let mut per_tujuan = Vec::new();
    for (k, label) in TUJUAN {
        let rows: Vec<&Tx> = keluar.iter().filter(|t| in_p(t) && tujuan_of(t) == k).collect();
        let mut docs: Vec<&str> = rows.iter().map(|t| t.doc.as_str()).collect();
        docs.sort();
        docs.dedup();
        let nilai: f64 = rows.iter().map(|t| t.item.and_then(|i| items[i].harga).unwrap_or(0.0) * t.qty).sum();
        per_tujuan.push(json!({ "tujuan": k, "label": label, "qty": r2(rows.iter().map(|t| t.qty).sum()), "trx": docs.len(),
            "nilai": if has_harga { json!(r2(nilai)) } else { Value::Null } }));
    }

    // ---- Harian ----
    let n_days = inp.hari.clamp(1.0, 120.0) as i64;
    let mut harian = Vec::new();
    for d in (0..n_days).rev() {
        let day = today - d as f64;
        let in_day = |t: &&Tx| t.t.floor() == day;
        harian.push(json!({
            "tanggal": ymd(day),
            "masuk": r2(masuk.iter().filter(in_day).map(|t| t.qty).sum()),
            "keluar": r2(keluar.iter().filter(in_day).map(|t| t.qty).sum()),
            "so": so_sessions.get(&(day as i64)).map(|v| v.len()).unwrap_or(0),
            "masukTrx": n_docs(&masuk, day),
            "keluarTrx": n_docs(&keluar, day),
        }));
    }

    // ---- Per petugas ----
    let mut pic: BTreeMap<String, [f64; 5]> = BTreeMap::new(); // trxM, qtyM, trxK, qtyK, so
    let mut seen: HashMap<(String, bool), Vec<String>> = HashMap::new();
    for (v, is_in) in [(&masuk, true), (&keluar, false)] {
        for t in v.iter().filter(|t| in_p(t)) {
            let e = pic.entry(t.petugas.clone()).or_default();
            let docs = seen.entry((t.petugas.clone(), is_in)).or_default();
            if !docs.contains(&t.doc) {
                docs.push(t.doc.clone());
                e[if is_in { 0 } else { 2 }] += 1.0;
            }
            e[if is_in { 1 } else { 3 }] += t.qty;
        }
    }
    for (p, n) in &so_count_pic {
        pic.entry(p.clone()).or_default()[4] = *n as f64;
    }
    let pic_out: Vec<Value> = pic
        .iter()
        .filter(|(n, _)| !n.is_empty())
        .map(|(n, v)| json!({ "nama": n, "trxMasuk": v[0], "qtyMasuk": r2(v[1]), "trxKeluar": v[2], "qtyKeluar": r2(v[3]), "entriSO": v[4], "totalQty": r2(v[1] + v[3]) }))
        .collect();

    // ---- Performa supplier (penerimaan yang memakai acuan Surat Permintaan) ----
    let order_time: HashMap<&str, f64> = order.iter().map(|t| (t.no.as_str(), t.t)).collect();
    let mut sup: BTreeMap<String, (Vec<String>, usize, usize, Vec<f64>)> = BTreeMap::new();
    for t in masuk.iter().filter(|t| in_p(t) && !t.pihak.is_empty()) {
        let e = sup.entry(t.pihak.clone()).or_default();
        if !e.0.contains(&t.doc) {
            e.0.push(t.doc.clone());
            if let Some(ot) = order_time.get(t.tujuan_ref.as_str()) {
                e.3.push((t.t - ot).max(0.0));
            }
        }
        let pakai_ref = !t.tujuan_ref.is_empty() || t.catatan.contains("dipesan") || t.catatan.contains("tidak ada di pesanan");
        if pakai_ref {
            e.1 += 1;
            if !(t.catatan.contains("dipesan") || t.catatan.contains("tidak ada di pesanan")) {
                e.2 += 1;
            }
        }
    }
    let sup_out: Vec<Value> = sup
        .iter()
        .map(|(n, (docs, baris, ok, lead))| {
            json!({ "nama": n, "kiriman": docs.len(), "barisDicek": baris, "sesuai": ok,
                "persen": if *baris > 0 { json!(r2(*ok as f64 * 100.0 / *baris as f64)) } else { Value::Null },
                "rataKirimHari": if lead.is_empty() { Value::Null } else { json!(r2(lead.iter().sum::<f64>() / lead.len() as f64)) } })
        })
        .collect();

    // ---- Jadwal pesan 7 hari ----
    let mut jadwal: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for r in &rs {
        if let Some(tg) = r["tanggalPesan"].as_str() {
            if tg <= ymd(today + 7.0).as_str() {
                jadwal.entry(tg.to_string()).or_default().push(r["nama"].as_str().unwrap_or("").to_string());
            }
        }
    }
    let jadwal_out: Vec<Value> = jadwal.iter().map(|(t, n)| json!({ "tanggal": t, "barang": n })).collect();

    // ---- Insight otomatis ----
    let mut ins: Vec<Value> = Vec::new();
    let mut add = |level: &str, judul: String, isi: String| ins.push(json!({ "level": level, "judul": judul, "isi": isi }));
    let pesan_now: Vec<String> = rs.iter().filter(|r| r["status"] == "SEKARANG").map(|r| r["nama"].as_str().unwrap_or("").to_string()).collect();
    if !pesan_now.is_empty() {
        add("kritis", format!("{} barang harus dipesan hari ini", pesan_now.len()), format!("{}. Buka menu Minta → Saran restock untuk langsung membuat Surat Permintaan.", list3(&pesan_now)));
    }
    let segera: Vec<&Value> = rs.iter().filter(|r| r["status"] == "SEGERA").collect();
    if let Some(first) = segera.first() {
        add("perhatian", format!("{} barang perlu dipesan dalam 3 hari", segera.len()), format!("Paling dekat: {} (pesan {}).", first["nama"].as_str().unwrap_or(""), first["tanggalPesan"].as_str().unwrap_or("-")));
    }
    kurang_list.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    if !kurang_list.is_empty() {
        let top: Vec<String> = kurang_list.iter().take(3).map(|(_, n, s, sat)| format!("{n} {} {sat}", fmt(*s))).collect();
        let nilai = if has_harga && nilai_kurang > 0.0 { format!(" Perkiraan kerugian {}.", rupiah(nilai_kurang)) } else { String::new() };
        add("perhatian", format!("{} barang fisiknya kurang dari sistem", kurang_list.len()), format!("Terbesar: {}.{nilai} Cek kemungkinan lupa dicatat sebagai Barang Keluar (dipakai/rusak).", top.join(", ")));
    }
    match (akurasi, akurasi_prev) {
        (Some(a), Some(p)) if a > p + 0.5 => add("bagus", format!("Akurasi opname naik jadi {}%", fmt(a)), format!("Sebelumnya {}%. Pencatatan makin rapi.", fmt(p))),
        (Some(a), Some(p)) if a + 0.5 < p => add("perhatian", format!("Akurasi opname turun jadi {}%", fmt(a)), format!("Sebelumnya {}%. Pastikan barang masuk/keluar selalu dicatat.", fmt(p))),
        (Some(a), None) => add("info", format!("Akurasi opname terakhir {}%", fmt(a)), "Persentase barang yang hasil hitungnya sama persis dengan stok sistem.".into()),
        _ => {}
    }
    // Lonjakan pemakaian: 7 hari terakhir vs rata-rata mingguan 28 hari sebelumnya
    let mut lonjak: Vec<(f64, String)> = Vec::new();
    for (i, it) in items.iter().enumerate() {
        let w: f64 = keluar.iter().filter(|t| t.item == Some(i) && t.t > now - 7.0).map(|t| t.qty).sum();
        let prev: f64 = keluar.iter().filter(|t| t.item == Some(i) && t.t > now - 35.0 && t.t <= now - 7.0).map(|t| t.qty).sum::<f64>() / 4.0;
        if prev > 0.0 && w >= 2.0 && w / prev >= 2.0 {
            lonjak.push((w / prev, format!("{} ({}x biasanya)", it.nama, fmt(w / prev))));
        }
    }
    lonjak.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    if !lonjak.is_empty() {
        let n: Vec<String> = lonjak.iter().map(|x| x.1.clone()).collect();
        add("perhatian", "Pemakaian melonjak minggu ini".into(), format!("{}. Kalau bukan karena ramai, cek kemungkinan salah input atau kebocoran.", list3(&n)));
    }
    let rusak = per_tujuan.iter().find(|x| x["tujuan"] == "RUSAK").cloned().unwrap_or(Value::Null);
    if rusak["qty"].as_f64().unwrap_or(0.0) > 0.0 {
        let nilai = rusak["nilai"].as_f64().filter(|v| *v > 0.0).map(|v| format!(" senilai {}", rupiah(v))).unwrap_or_default();
        add("perhatian", "Ada barang rusak / expired".into(), format!("{} transaksi, total {} qty{nilai} dalam {} hari. Atur FIFO (yang lama dipakai dulu).", rusak["trx"], fmt(rusak["qty"].as_f64().unwrap_or(0.0)), inp.hari));
    }
    if !diam.is_empty() {
        add("info", format!("{} barang tidak bergerak {} hari", diam.len(), inp.hari), format!("{}. Stok mengendap = uang tertahan; kurangi pesanan berikutnya.", list3(&diam)));
    }
    if let Some((n, (_, baris, ok, _))) = sup.iter().filter(|(_, v)| v.1 >= 3).min_by(|a, b| (a.1.2 * 1000 / a.1.1.max(1)).cmp(&(b.1.2 * 1000 / b.1.1.max(1)))) {
        let p = *ok as f64 * 100.0 / (*baris).max(1) as f64;
        if p < 90.0 {
            add("perhatian", format!("Kiriman {n} sering tidak sesuai", ), format!("Hanya {}% baris sesuai pesanan. Pakai tombol Lapor selisih (WA) setiap kali barang datang tidak sesuai.", fmt(p)));
        }
    }
    let leads: Vec<f64> = sup.values().flat_map(|v| v.3.iter().copied()).collect();
    if leads.len() >= 2 {
        let avg = leads.iter().sum::<f64>() / leads.len() as f64;
        if (avg - inp.lead).abs() >= 1.0 {
            add("info", format!("Rata-rata kiriman datang {} hari setelah dipesan", fmt(avg)), format!("Pengaturan Lead_Time_Hari kamu {} hari. Samakan supaya saran restock lebih tepat.", fmt(inp.lead)));
        }
    }
    let last_so = so_sessions.keys().next_back().copied();
    match last_so {
        None => add("info", "Belum ada stock opname".into(), "Lakukan opname pertama supaya stok fisik, selisih, dan saran restock bisa dihitung.".into()),
        Some(d) if today - d as f64 >= 7.0 => add("perhatian", format!("Opname terakhir {} hari lalu", (today - d as f64) as i64), "Disarankan opname minimal seminggu sekali.".into()),
        _ => {}
    }
    drop(add);
    if ins.is_empty() {
        ins.push(json!({ "level": "bagus", "judul": "Semua aman", "isi": "Tidak ada stok kritis maupun selisih. Pertahankan!" }));
    }

    // ---- Riwayat (untuk lihat & hapus data yang sudah masuk) ----
    let mut docs: BTreeMap<(String, String), Value> = BTreeMap::new();
    for (jenis, v) in [("MASUK", &masuk), ("KELUAR", &keluar), ("ORDER", &order)] {
        for t in v.iter() {
            if t.doc.is_empty() {
                continue;
            }
            let e = docs.entry((jenis.to_string(), t.doc.clone())).or_insert_with(|| {
                json!({ "id": t.doc, "jenis": jenis, "noDok": t.no, "tanggal": t.tanggal, "t": t.t, "petugas": t.petugas,
                    "pihak": t.pihak, "tujuan": if jenis == "KELUAR" { json!(tujuan_of(t)) } else { Value::Null }, "items": [] })
            });
            e["items"].as_array_mut().unwrap().push(json!({ "nama": t.nama, "qty": t.qty, "satuan": t.satuan }));
        }
    }
    let mut docs_v: Vec<Value> = docs.into_values().collect();
    docs_v.sort_by(|a, b| b["t"].as_f64().partial_cmp(&a["t"].as_f64()).unwrap_or(std::cmp::Ordering::Equal));
    docs_v.truncate(80);
    let so_hist: Vec<Value> = so_sessions
        .iter()
        .rev()
        .take(10)
        .map(|(d, v)| {
            json!({ "tanggal": ymd(*d as f64), "entri": v.iter().map(|(id, nama, qty, sat, lok, p)| json!({ "id": id, "nama": nama, "qty": qty, "satuan": sat, "lokasi": lok, "petugas": p })).collect::<Vec<_>>() })
        })
        .collect();

    json!({
        "periode": { "hari": inp.hari, "dari": ymd(from), "sampai": ymd(now) },
        "punyaHarga": has_harga,
        "kpi": {
            "barangAktif": items.len(),
            "perluRestock": pesan_now.len(),
            "segera": segera.len(),
            "selisihKurang": sel_kurang,
            "selisihLebih": sel_lebih,
            "nilaiKurang": if has_harga { json!(r2(nilai_kurang)) } else { Value::Null },
            "nilaiStok": if has_harga { json!(r2(nilai_stok)) } else { Value::Null },
            "akurasi": akurasi, "akurasiSebelum": akurasi_prev,
            "masukQty": r2(masuk_qty), "masukTrx": docs_in(&masuk),
            "keluarQty": r2(keluar_qty), "keluarTrx": docs_in(&keluar),
            "opnameTerakhir": last_so.map(|d| ymd(d as f64)),
        },
        "keluarPerTujuan": per_tujuan,
        "harian": harian,
        "sesiSO": sesi,
        "items": rows_out,
        "pic": pic_out,
        "supplier": sup_out,
        "jadwal": jadwal_out,
        "insight": ins,
        "riwayat": { "docs": docs_v, "so": so_hist },
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::restock::days_from_civil;

    #[test]
    fn dashboard_basic() {
        let s = |x: &str| Value::String(x.into());
        let n = |x: f64| json!(x);
        let master = vec![
            vec![s("A1"), s("Susu"), s("ml"), n(9000.0), s("SUSU"), n(10000.0), n(1000.0), s("Ya"), s(""), s(""), s(""), s(""), n(20.0)],
            vec![s("A2"), s("Gula"), s("gr"), n(500.0), s("POKOK"), n(500.0), n(0.0), s("Ya")],
        ];
        let so = vec![
            vec![s("2026-12-01 08:00:00"), s("SADAM"), s("A1"), s("Susu"), n(10000.0), s(""), s("ml"), n(10000.0), n(0.0), s(""), s("so1")],
            vec![s("2026-12-06 08:00:00"), s("SADAM"), s("A1"), s("Susu"), n(8000.0), s(""), s("ml"), n(9000.0), n(-1000.0), s(""), s("so2")],
        ];
        let keluar = vec![vec![s("2026-12-05 10:00:00"), s("2026-12-05"), s("SJ-1"), s("NICO"), s("A1"), s("Susu"), s("ml"), n(1000.0), s(""), s(""), s(""), s("d1-1"), s("RUSAK")]];
        let now = days_from_civil(2026, 12, 6) as f64 + 0.5;
        let v = compute(&Input { master: &master, log_so: &so, masuk: &[], keluar: &keluar, order: &[], lead: 2.0, hari_stok: 7.0, hari: 30.0, now });
        assert_eq!(v["kpi"]["selisihKurang"], 1);
        assert_eq!(v["kpi"]["nilaiKurang"], json!(20000.0));
        assert_eq!(v["keluarPerTujuan"][3]["qty"], json!(1000.0));
        assert_eq!(v["riwayat"]["docs"][0]["id"], "d1");
        assert!(v["insight"].as_array().unwrap().iter().any(|i| i["judul"].as_str().unwrap().contains("rusak")));
        assert_eq!(v["sesiSO"].as_array().unwrap().len(), 2);
    }
}


/// Ambil semua tab yang dibutuhkan (1 request) lalu hitung ringkasan. Dipakai /api/dashboard dan ringkasan pagi.
pub async fn muat(sheets: &crate::Sheets, hari: f64) -> crate::AppResult<(Value, serde_json::Map<String, Value>)> {
    let d = sheets
        .batch_get(
            &["Master_Barang!A2:M", "Log_SO!A2:K", "Barang_Masuk!A2:M", "Barang_Keluar!A2:M", "Order_Gudang!A2:M", "Pengaturan!A2:B"],
            "UNFORMATTED_VALUE",
        )
        .await?;
    let p = crate::pengaturan_map(&d[5]);
    let num_setting = |k: &str, def: f64| {
        p.get(k)
            .and_then(|v| v.as_str())
            .and_then(|s| s.trim().replace(',', ".").parse::<f64>().ok())
            .filter(|v| *v >= 0.0)
            .unwrap_or(def)
    };
    let out = compute(&Input {
        master: &d[0],
        log_so: &d[1],
        masuk: &d[2],
        keluar: &d[3],
        order: &d[4],
        lead: num_setting("Lead_Time_Hari", 2.0),
        hari_stok: num_setting("Stok_Untuk_Hari", 7.0),
        hari,
        now: crate::restock::now_serial(),
    });
    Ok((out, p))
}
