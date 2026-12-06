# Portal Operasional (PWA)

Aplikasi web untuk usaha kecil: **Portal** berisi kartu modul, dengan modul inti **Persediaan**
(stock opname, terima barang, barang keluar, permintaan, dokumen, ringkasan, data induk).
Dibuka dari HP atau laptop, bisa dipasang seperti aplikasi biasa. Database memakai **Google Sheets milik masing-masing pemakai**.

> Panduan pasang langkah demi langkah (bahasa sangat sederhana) ada di file panduan yang dibagikan bersama kode ini.

## Fitur

- **Portal**: sapaan, kartu modul, **Info Cepat** (cuaca, jam buka, libur nasional, kurs), mode gelap dengan efek lingkaran.
- **Persediaan**: Ringkasan stok (akurasi opname, barang kritis, saran pesan, PDF & WA), Stock Opname, Terima Barang,
  Barang Keluar (dijual / dipakai / retur / rusak / transfer), Permintaan, Dokumen, Koreksi Data.
- **Data Induk** lewat web: Daftar Barang, Petugas, Pemasok. **Tidak ada hapus**, hanya nonaktif.
- **Database & Migrasi**: periksa & siapkan tab otomatis, kunci Sheet dari edit manual (mode peringatan),
  impor CSV (cocokkan kolom → pratinjau → impor, cadangan dibuat dulu), dan prompt migrasi dengan AI.
- **Antrean di HP + 1 tombol "Kirim hasil"**: semua input (termasuk data induk) disimpan dulu di HP, lalu dikirim sekaligus.
  Hemat kuota Google Sheets dan aman untuk batas 10 detik Vercel. Kiriman ulang tidak dobel (`ID_Entri`).
- **PIN di-hash** (`h1:…`). PIN lama berupa angka otomatis diganti hash saat petugas login pertama kali.
- **Integrasi gratis (opsional)**: ringkasan stok ke **bot Telegram** (resmi), **WA otomatis lewat OpenWA** (server sendiri),
  **ringkasan pagi 07.00 WIB** (Vercel Cron), dan **isi nama barang dari barcode** (Open Food Facts). Tanpa diatur, WA tetap lewat link `wa.me`.
- **Brand 2 warna + logo** dari menu Pengaturan, langsung berlaku di semua HP.
- **Modul komunitas**: tambah modul/widget lewat `public/modul/modul.json` (hanya dari alamat aplikasi sendiri). Lihat `docs/PANDUAN-MODUL.md`.

## Struktur file

```
.
├── api/                      # Serverless Functions Rust (1 file = 1 fungsi, maks 12 di Vercel Hobby; sekarang 12, jadi tambahan fitur server digabung ke file yang ada)
│   ├── master.rs             # GET  /api/master            barang aktif, petugas (tanpa PIN), pengaturan, pemasok
│   ├── login.rs              # POST /api/login             nama + PIN -> token 30 hari (+ upgrade PIN ke hash)
│   ├── so_batch.rs           # POST /api/so/batch          antrean opname -> Log_SO
│   ├── transaksi.rs          # POST /api/transaksi/batch   Barang_Masuk / Barang_Keluar / Order_Gudang
│   ├── dashboard.rs          # GET  /api/dashboard?hari=30 ringkasan stok
│   ├── restock.rs            # GET  /api/restock           saran pesan
│   ├── hapus.rs              # POST /api/hapus             hapus transaksi salah input (dicatat di Log_Hapus)
│   ├── pengaturan.rs         # POST /api/pengaturan        nama usaha, warna, logo, kop surat
│   ├── brand.rs              # GET  /api/manifest, /api/logo
│   ├── induk.rs              # GET  /api/induk?jenis=…  +  POST /api/induk/batch  (barang, petugas, pemasok)
│   ├── db.rs                 # POST /api/db/siapkan, /api/db/kunci, /api/impor/batch
│   └── notif.rs              # /api/notif?f=status|wa|tes|ringkasan|pagi  (Telegram, OpenWA, cron pagi)
├── core/                     # kode bersama Rust: Google auth + klien Sheets (lib.rs), dashboard, restock,
│                             # induk.rs (template tab, hash PIN, rencana tambah/ubah/nonaktif)
├── src/
│   ├── main.tsx              # pasang tema, brand, modul bawaan, widget, manifest modul komunitas
│   ├── App.tsx               # Login -> Portal / Workspace modul
│   ├── shell/                # Portal depan, Workspace (sidebar, tab bar, Kirim hasil), panel kanan atas
│   ├── modul/                # registri modul & widget, event bus, antrean bersama, konteks window.Portal, ikon
│   │   └── bawaan/           # modul Persediaan & kerangka SDM
│   ├── widget/               # widget Info Cepat bawaan
│   ├── pages/                # halaman Persediaan; pages/induk = Data Induk + Database & Migrasi
│   ├── components/           # komponen kecil (pemilih barang, scanner, grafik, toast, judul halaman)
│   ├── lib/                  # API, penyimpanan HP (IndexedDB), brand, tema, rute, CSV, data induk
│   └── styles/portal.css     # gaya portal (liquid glass) dari desain referensi
├── public/modul/modul.json   # daftar modul komunitas (kosong = tidak ada)
├── docs/                     # TEMPLATE-DATABASE, PANDUAN-MODUL, PROMPT-MIGRASI-AI, ANTI-BUG-TAMPILAN
├── alat/                     # cek_tumpuk.py (prototipe) & cek_tumpuk_app.mjs (aplikasi): cek elemen numpuk/terpotong
├── contoh-modul/             # contoh modul & widget komunitas
└── vercel.json               # rewrite endpoint + fallback SPA
```

## Google Sheet

Template lengkap dan aturan kolom: **`docs/TEMPLATE-DATABASE.md`**. Ringkasnya:

- Tab wajib: `Master_Barang`, `Log_SO`, `Barang_Masuk`, `Barang_Keluar`, `Order_Gudang`, `Petugas`, `Supplier`, `Pengaturan`
  (`Log_Hapus` dan `Cadangan_…` dibuat otomatis).
- `Master_Barang!D` (`Stok_Sistem`) berisi **satu rumus** di D1 dan tidak pernah ditulis aplikasi.
- Kolom M: `Harga_Beli` (Master_Barang) dan `Tujuan_Ref` (tab transaksi).
- Tab yang kurang bisa dibuat dari aplikasi: **Database & Migrasi → Periksa & siapkan**.

## Environment Variables (Vercel)

| Nama | Wajib | Isi |
| --- | --- | --- |
| `GOOGLE_SPREADSHEET_ID` | ya | ID Google Sheet (bagian di antara `/d/` dan `/edit` pada link) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | ya | `client_email` dari file JSON Service Account |
| `GOOGLE_PRIVATE_KEY` | ya | `private_key` dari file JSON (boleh dengan `\n`) |
| `APP_ACCESS_KEY` | ya | kode akses yang diketik petugas saat pertama membuka aplikasi. **Jangan diganti** setelah dipakai: PIN di-hash memakai kode ini (kalau terpaksa diganti, isi ulang PIN semua petugas lewat Data Induk). |

| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | tidak | bot Telegram untuk ringkasan stok (dari @BotFather) |
| `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION` | tidak | server [OpenWA](https://github.com/rmyndharis/OpenWA) milik sendiri untuk WA otomatis (pakai nomor khusus: WA tidak resmi, ada risiko blokir) |
| `CRON_SECRET` | tidak | kata acak; mengaktifkan ringkasan pagi otomatis jam 07.00 WIB (`vercel.json` → `crons`) |

Nama, warna, dan logo diatur dari menu **Pengaturan** di aplikasi. Setelah mengubah Environment Variables, lakukan **Redeploy**.

## Jalankan di komputer (untuk developer)

```bash
npm install
npm run dev            # tampilan saja (API butuh `vercel dev`)
npx vercel dev         # tampilan + API Rust, butuh file .env (lihat .env.example)
cargo test --lib       # tes backend
node alat/cek_tumpuk_app.mjs http://localhost:5173   # cek tampilan numpuk di 4 ukuran x terang/gelap
```
