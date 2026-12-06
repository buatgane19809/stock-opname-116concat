//! Hitung saran restock dari data di Sheet.
//!
//! Cara hitung (sederhana, mudah dijelaskan):
//! 1. Pemakaian per hari = (hasil Opname lama + barang masuk sejak itu - hasil Opname terakhir) / jumlah hari.
//! 2. Perkiraan stok sekarang = Opname terakhir + masuk - keluar sesudahnya - pemakaian sejak Opname terakhir.
//! 3. Titik pesan = pemakaian/hari x waktu kirim supplier + Batas_Min.
//!    Kalau stok sudah di bawah titik pesan -> "pesan sekarang".
//! 4. Jumlah saran = cukup untuk N hari (Stok_Untuk_Hari) + Batas_Min.
//!    Kalau barang belum pernah 2x di-Opname, pakai Batas_Min saja.

use serde_json::{Value, json};
use std::collections::{BTreeMap, HashMap};

use crate::{cell_num, cell_str};

/// Nomor hari ala Google Sheets (1899-12-30 = 0) dari tanggal kalender.
pub fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468 + 25569 // 25569 = serial 1970-01-01
}

pub fn civil_from_serial(serial: f64) -> (i64, i64, i64) {
    let z = serial.floor() as i64 - 25569 + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

pub fn ymd(serial: f64) -> String {
    let (y, m, d) = civil_from_serial(serial);
    format!("{y:04}-{m:02}-{d:02}")
}

/// Baca waktu dari sel: angka serial Sheets, "2026-12-06 09:10:00", atau "06/12/2026 9.10.00".
pub fn parse_when(v: Option<&Value>) -> Option<f64> {
    match v {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::String(s)) => {
            let s = s.trim().trim_start_matches('\'');
            let mut it = s.splitn(2, [' ', 'T']);
            let date = it.next()?;
            let time = it.next().unwrap_or("");
            let parts: Vec<i64> = date.split(['-', '/']).filter_map(|p| p.trim().parse().ok()).collect();
            if parts.len() != 3 {
                return None;
            }
            let (y, m, d) = if parts[0] > 31 { (parts[0], parts[1], parts[2]) } else { (parts[2], parts[1], parts[0]) };
            if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
                return None;
            }
            let t: Vec<f64> = time.split([':', '.']).filter_map(|p| p.trim().parse().ok()).collect();
            let frac = (t.first().unwrap_or(&0.0) * 3600.0 + t.get(1).unwrap_or(&0.0) * 60.0 + t.get(2).unwrap_or(&0.0)) / 86400.0;
            Some(days_from_civil(y, m, d) as f64 + frac)
        }
        _ => None,
    }
}

/// Serial "sekarang" jam Jakarta (UTC+7).
pub fn now_serial() -> f64 {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs_f64())
        .unwrap_or(0.0);
    secs / 86400.0 + 25569.0 + 7.0 / 24.0
}

#[derive(Default)]
struct Track {
    so_days: BTreeMap<i64, (f64, f64)>, // hari -> (jumlah qty semua rak, jam entri terakhir)
    masuk: Vec<(f64, f64)>,
    keluar: Vec<(f64, f64)>,
}

fn r2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

/// master: Master_Barang!A2:L, log_so: Log_SO!A2:E, masuk/keluar: Barang_X!A2:H
pub fn compute(
    master: &[Vec<Value>],
    log_so: &[Vec<Value>],
    masuk: &[Vec<Value>],
    keluar: &[Vec<Value>],
    lead: f64,
    hari_stok: f64,
    now: f64,
) -> Vec<Value> {
    struct M {
        sku: String,
        nama: String,
        satuan: String,
        kategori: String,
        stok: Option<f64>,
        min: Option<f64>,
    }
    let mut items: Vec<M> = Vec::new();
    let mut by_sku: HashMap<String, usize> = HashMap::new();
    let mut by_nama: HashMap<String, usize> = HashMap::new();
    for r in master {
        let sku = cell_str(r.first());
        let nama = cell_str(r.get(1));
        if sku.is_empty() && nama.is_empty() {
            continue;
        }
        let aktif = cell_str(r.get(7)).to_uppercase();
        if matches!(aktif.as_str(), "TIDAK" | "NONAKTIF" | "NON AKTIF" | "NO" | "N" | "FALSE" | "0") {
            continue;
        }
        let i = items.len();
        if !sku.is_empty() {
            by_sku.insert(sku.to_lowercase(), i);
        }
        if !nama.is_empty() {
            by_nama.insert(nama.to_lowercase(), i);
        }
        items.push(M {
            nama: if nama.is_empty() { sku.clone() } else { nama },
            sku,
            satuan: cell_str(r.get(2)),
            stok: cell_num(r.get(3)),
            kategori: cell_str(r.get(4)),
            min: cell_num(r.get(6)).filter(|m| *m > 0.0),
        });
    }
    let find = |sku: &str, nama: &str| -> Option<usize> {
        if !sku.is_empty() {
            if let Some(i) = by_sku.get(&sku.to_lowercase()) {
                return Some(*i);
            }
        }
        by_nama.get(&nama.to_lowercase()).copied()
    };

    let mut tr: Vec<Track> = (0..items.len()).map(|_| Track::default()).collect();
    // Log_SO: Timestamp | Petugas | SKU | Nama | Qty
    for r in log_so {
        let (Some(t), Some(q)) = (parse_when(r.first()), cell_num(r.get(4))) else { continue };
        let Some(i) = find(&cell_str(r.get(2)), &cell_str(r.get(3))) else { continue };
        let e = tr[i].so_days.entry(t.floor() as i64).or_insert((0.0, t));
        e.0 += q;
        e.1 = e.1.max(t);
    }
    // Barang_Masuk / Keluar: Timestamp | Tanggal | No | Petugas | SKU | Nama | Satuan | Qty
    for (rows, is_in) in [(masuk, true), (keluar, false)] {
        for r in rows {
            let (Some(t), Some(q)) = (parse_when(r.first()), cell_num(r.get(7))) else { continue };
            let Some(i) = find(&cell_str(r.get(4)), &cell_str(r.get(5))) else { continue };
            if is_in { tr[i].masuk.push((t, q)) } else { tr[i].keluar.push((t, q)) }
        }
    }

    let today = now.floor();
    let mut out: Vec<(u8, f64, Value)> = Vec::new();
    for (m, t) in items.iter().zip(tr.iter()) {
        let sum = |v: &[(f64, f64)], a: f64, b: f64| v.iter().filter(|(x, _)| *x > a && *x <= b).map(|(_, q)| q).sum::<f64>();
        let so: Vec<(f64, f64)> = t.so_days.values().map(|(q, ts)| (*ts, *q)).collect();
        let mut daily: Option<f64> = None;
        let current: Option<f64>;
        let mut dasar = String::new();
        if let Some(&(t_n, q_n)) = so.last() {
            if so.len() >= 2 {
                // Opname paling lama dalam 60 hari terakhir (kalau tidak ada, Opname sebelumnya)
                let prev = &so[..so.len() - 1];
                let &(t0, q0) = prev.iter().find(|(x, _)| t_n - *x <= 60.0).unwrap_or(prev.last().unwrap());
                let span = t_n - t0;
                if span >= 0.5 {
                    let usage = q0 + sum(&t.masuk, t0, t_n) - q_n;
                    daily = Some((usage / span).max(0.0));
                    dasar = format!("dari Opname {} s/d {}", ymd(t0), ymd(t_n));
                }
            }
            let since = (now - t_n).max(0.0);
            current = Some(q_n + sum(&t.masuk, t_n, f64::MAX) - sum(&t.keluar, t_n, f64::MAX) - daily.unwrap_or(0.0) * since);
            if dasar.is_empty() {
                dasar = "baru 1x Opname, pakai Batas_Min".into();
            }
        } else {
            current = m.stok;
            dasar = "belum pernah Opname, pakai stok sistem".into();
        }

        let min = m.min.unwrap_or(0.0);
        let cur = current.unwrap_or(0.0);
        let (status, pesan_dalam, habis, saran, tanggal): (&str, Option<f64>, Option<f64>, f64, Option<String>);
        match daily {
            Some(d) if d > 0.0 => {
                let rop = d * lead + min;
                let pd = (cur - rop) / d;
                let target = d * (lead + hari_stok) + min;
                saran = if pd <= 0.0 { (target - cur).max(0.0) } else { d * hari_stok };
                status = if pd <= 0.0 || cur <= min { "SEKARANG" } else if pd <= 3.0 { "SEGERA" } else { "AMAN" };
                pesan_dalam = Some(pd);
                habis = Some(cur.max(0.0) / d);
                tanggal = Some(ymd(today + pd.max(0.0).floor()));
            }
            _ if min > 0.0 && current.is_some() => {
                status = if cur <= min { "SEKARANG" } else { "AMAN" };
                saran = if cur <= min { (2.0 * min - cur).max(0.0) } else { 0.0 };
                pesan_dalam = if cur <= min { Some(0.0) } else { None };
                habis = None;
                tanggal = if cur <= min { Some(ymd(today)) } else { None };
                if daily.is_some() {
                    dasar = "tidak ada pemakaian tercatat, pakai Batas_Min".into();
                }
            }
            _ => {
                status = if daily == Some(0.0) { "AMAN" } else { "KURANG_DATA" };
                saran = 0.0;
                pesan_dalam = None;
                habis = None;
                tanggal = None;
                dasar = if daily == Some(0.0) {
                    "tidak ada pemakaian tercatat".into()
                } else {
                    "butuh 2x Opname atau isi Batas_Min".into()
                };
            }
        }
        let rank = match status { "SEKARANG" => 0, "SEGERA" => 1, "AMAN" => 2, _ => 3 };
        out.push((
            rank,
            pesan_dalam.unwrap_or(f64::MAX),
            json!({
                "sku": m.sku, "nama": m.nama, "satuan": m.satuan, "kategori": m.kategori,
                "min": m.min,
                "stok": current.map(r2),
                "pakaiPerHari": daily.map(|d| (d * 1000.0).round() / 1000.0),
                "habisDalam": habis.map(r2),
                "pesanDalam": pesan_dalam.map(r2),
                "tanggalPesan": tanggal,
                "saranQty": r2(saran),
                "status": status,
                "dasar": dasar,
            }),
        ));
    }
    out.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal)));
    out.into_iter().map(|x| x.2).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates() {
        assert_eq!(days_from_civil(1899, 12, 30), 0);
        assert_eq!(days_from_civil(2026, 12, 6), 46362);
        assert_eq!(ymd(46362.7), "2026-12-06");
        let v = Value::String("2026-12-06 12:00:00".into());
        assert!((parse_when(Some(&v)).unwrap() - 46362.5).abs() < 1e-9);
        let v = Value::String("06/12/2026 6.00.00".into());
        assert!((parse_when(Some(&v)).unwrap() - 46362.25).abs() < 1e-9);
    }

    #[test]
    fn usage_based() {
        let s = |x: &str| Value::String(x.into());
        let n = |x: f64| json!(x);
        let master = vec![vec![s("KK1"), s("Susu"), s("ml"), n(0.0), s("Bahan"), n(0.0), n(1000.0), s("Ya")]];
        // Opname 1 Des: 10000 ml, masuk 3 Des 5000, Opname 6 Des: 9000 -> pakai 6000 / 5 hari = 1200/hari
        let so = vec![
            vec![s("2026-12-01 08:00:00"), s("A"), s("KK1"), s("Susu"), n(10000.0)],
            vec![s("2026-12-06 08:00:00"), s("A"), s("KK1"), s("Susu"), n(9000.0)],
        ];
        let masuk = vec![vec![s("2026-12-03 10:00:00"), s(""), s(""), s(""), s("KK1"), s("Susu"), s("ml"), n(5000.0)]];
        let now = days_from_civil(2026, 12, 6) as f64 + 8.0 / 24.0;
        let r = compute(&master, &so, &masuk, &[], 2.0, 7.0, now);
        assert_eq!(r[0]["pakaiPerHari"], json!(1200.0));
        // titik pesan = 1200*2 + 1000 = 3400; (9000-3400)/1200 = 4.67 hari -> AMAN, pesan 10 Des
        assert_eq!(r[0]["status"], "AMAN");
        assert_eq!(r[0]["tanggalPesan"], "2026-12-10");
        assert_eq!(r[0]["saranQty"], json!(8400.0));
    }
}
