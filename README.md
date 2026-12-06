# Stock Opname App (PWA)

Aplikasi web untuk **stock opname, terima barang, permintaan barang (order ke supplier/gudang) dan barang keluar**,
dibuka dari HP dan bisa dipasang di layar utama seperti aplikasi biasa. Database memakai **Google Sheets milik masing-masing pemakai**.

> Panduan setup langkah demi langkah (bahasa awam) ada di dokumen panduan yang dibagikan bersama repo ini.

## Fitur

- **Login petugas pakai PIN** (daftar petugas di tab `Petugas`), plus **kode akses** per toko (`APP_ACCESS_KEY`).
- **Offline-first**: daftar barang (`Master_Barang`) disimpan di HP (IndexedDB). Scan & cari barang instan tanpa internet.
- **Scan barcode/QR pakai kamera HP** (`html5-qrcode`), **scanner genggam** (yang mengetik + Enter), atau **ketik SKU / nama barang**.
  Barang yang belum terdaftar tetap boleh dicatat dengan nama manual.
- **Stock Opname**: hitung fisik per lokasi rak, langsung terlihat selisih dengan stok sistem.
- **Terima Barang**: bisa mengambil isi dari Surat Permintaan, membandingkan *dipesan vs diterima*,
  lalu **kirim laporan selisih ke WhatsApp supplier** (link `wa.me`, tanpa API).
- **Permintaan Barang**: buat **Surat Permintaan Barang** dan **kirim ke WhatsApp supplier** (`wa.me`).
- **Barang Keluar** (menu Menu): cetak **Surat Jalan**.
- **Cetak / simpan PDF**: Surat Jalan, Surat Permintaan Barang, Bukti Penerimaan Barang, Berita Acara Stock Opname.
- **Antrean lokal + 1x kirim**: semua input disimpan dulu di HP, lalu tombol **"Kirim / Sync Hasil (X item)"** mengirim
  semuanya sekaligus (hemat kuota Google Sheets 60 write/menit, aman untuk batas 10 detik Vercel Free). Kiriman ulang tidak dobel.
- **Branding bebas**: nama, warna, dan logo diatur lewat Environment Variables + file `public/logo.png`.

## Arsitektur

```
.
├── api/                  # Serverless Functions Rust (vercel_runtime) -> /api/*
│   ├── master.rs         # GET  /api/master          (Master_Barang + Petugas + Pengaturan + Supplier)
│   ├── login.rs          # POST /api/login           (nama + PIN -> token sesi 30 hari)
│   ├── so_batch.rs       # POST /api/so/batch        (antrean SO -> 1x append ke Log_SO)
│   └── transaksi.rs      # POST /api/transaksi/batch (Masuk/Keluar/Order -> append per tab)
├── core/lib.rs           # Google Service Account JWT (jsonwebtoken) + klien Sheets API (reqwest rustls)
├── Cargo.toml            # setiap file api/*.rs didaftarkan sebagai [[bin]]
├── src/                  # Frontend React + Vite + TypeScript + Tailwind (mobile-first, PWA)
├── public/logo.png       # logo aplikasi (ganti dengan logo sendiri, PNG persegi 512x512)
├── vercel.json           # rewrites /api/so/batch & /api/transaksi/batch + SPA fallback
└── vite.config.ts        # manifest PWA dibuat dari Environment Variables
```

## Struktur Google Sheet

| Tab | Kolom |
| --- | --- |
| `Master_Barang` | SKU, Nama_Barang, Satuan, Stok_Sistem, Kategori, Stok_Awal, Batas_Min, Aktif |
| `Log_SO` | Timestamp, Petugas, SKU, Nama_Barang, Qty_Fisik, Lokasi_Rak, Satuan, Stok_Sistem, Selisih, Catatan, ID_Entri |
| `Barang_Masuk` / `Order_Gudang` / `Barang_Keluar` | Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Diterima_Dari / Supplier_Tujuan / Dikirim_Ke, Keterangan, Catatan_Item, ID_Entri |
| `Petugas` | Nama, PIN, Aktif |
| `Supplier` | Nama, No_WA, Keterangan |
| `Pengaturan` | Kunci, Nilai (Nama_Usaha, Alamat, Telepon, Kota, Catatan_Kaki) |

`Stok_Sistem` dihitung otomatis oleh rumus: `Stok_Awal + total Barang_Masuk − total Barang_Keluar` (dicocokkan per nama barang).
Kolom `SKU` boleh kosong.

## Environment Variables (Vercel)

| Nama | Wajib | Isi |
| --- | --- | --- |
| `GOOGLE_SPREADSHEET_ID` | ya | ID Google Sheet (bagian di antara `/d/` dan `/edit` pada link) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | ya | `client_email` dari file JSON Service Account |
| `GOOGLE_PRIVATE_KEY` | ya | `private_key` dari file JSON (boleh dengan `\n`) |
| `APP_ACCESS_KEY` | ya | kode akses yang diketik petugas saat pertama membuka aplikasi |
| `VITE_APP_NAME` | tidak | nama aplikasi (judul & nama ikon di HP) |
| `VITE_APP_SHORT_NAME` | tidak | nama pendek di bawah ikon HP |
| `VITE_APP_TAGLINE` | tidak | teks kecil di bawah judul |
| `VITE_THEME_COLOR` | tidak | warna utama, mis. `#6F4E37` |
| `VITE_LOGO_FILE` | tidak | nama file logo di `public/` (default `logo.png`) |

Setelah mengubah Environment Variables, lakukan **Redeploy** di Vercel.

## Jalankan di komputer (opsional, untuk developer)

```bash
npm install
npm run dev            # tampilan saja (API butuh `vercel dev`)
npx vercel dev         # tampilan + API Rust, butuh file .env (lihat .env.example)
cargo test --lib       # tes kecil backend
```
