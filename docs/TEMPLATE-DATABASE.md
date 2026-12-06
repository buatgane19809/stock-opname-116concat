# Template Database (Google Sheet)

Google Sheet milik pemakai adalah database aplikasi. **Semua data diisi dan diubah lewat web**, tidak diketik langsung di Sheet. Satu-satunya pengecualian adalah saat **migrasi** (lihat bagian terakhir).

## Aturan umum
- Baris 1 setiap tab berisi judul kolom **persis** seperti di bawah (huruf besar/kecil dan garis bawah sama).
- Tab yang belum ada dibuat otomatis oleh tombol **Database & Migrasi → Periksa & siapkan database**. Tombol ini tidak pernah menghapus atau menimpa data.
- Data tidak dihapus. Barang, petugas, dan pemasok hanya **dinonaktifkan** (`Aktif = TIDAK`). Penghapusan transaksi dicatat di `Log_Hapus`.
- Angka ditulis sebagai angka murni (tanpa `Rp` dan titik ribuan). Waktu: `YYYY-MM-DD HH:mm:ss`, tanggal: `YYYY-MM-DD`.
- `PIN` dan `No_WA` disimpan sebagai teks supaya angka 0 di depan tidak hilang. `No_WA` diawali `62`.
- Setelah migrasi, aktifkan **Kunci Sheet dari edit manual** supaya perubahan langsung di Sheet memunculkan peringatan.

## Tab dan kolom

| Tab | Kolom (A, B, C, …) | Diisi dari |
|---|---|---|
| `Master_Barang` | SKU, Nama_Barang, Satuan, Stok_Sistem, Kategori, Stok_Awal, Batas_Min, Aktif, Satuan_2, Isi_Satuan_2, Satuan_3, Isi_Satuan_3, Harga_Beli | Data Induk → Daftar Barang |
| `Log_SO` | Timestamp, Petugas, SKU, Nama_Barang, Qty_Fisik, Lokasi_Rak, Satuan, Stok_Sistem, Selisih, Catatan, ID_Entri | Stock Opname |
| `Barang_Masuk` | Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Diterima_Dari, Keterangan, Catatan_Item, ID_Entri, Tujuan_Ref | Terima Barang |
| `Barang_Keluar` | Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Dikirim_Ke, Keterangan, Catatan_Item, ID_Entri, Tujuan_Ref | Barang Keluar |
| `Order_Gudang` | Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Supplier_Tujuan, Keterangan, Catatan_Item, ID_Entri, Tujuan_Ref | Permintaan |
| `Petugas` | Nama, PIN, Aktif | Data Induk → Petugas |
| `Supplier` | Nama, No_WA, Keterangan, Aktif | Data Induk → Pemasok |
| `Pengaturan` | Kunci, Nilai | Pengaturan (brand & usaha) |
| `Log_Hapus` | Waktu_Hapus, Petugas, Tab, ID_Entri, Alasan, Isi_Data | Otomatis saat menghapus transaksi |

### Catatan kolom
- `Tujuan_Ref` (kolom M tab transaksi): di `Barang_Keluar` berisi tujuan (DIJUAL, DIPAKAI, RETUR, RUSAK, TRANSFER, LAINNYA); di `Barang_Masuk` berisi No. Surat Permintaan acuan; di `Order_Gudang` boleh kosong.
- `Harga_Beli` (kolom M Master_Barang): harga beli per **satuan terkecil**, angka murni.
- `PIN` disimpan sebagai hash `h1:…`. PIN lama berupa angka otomatis diganti hash saat petugas login pertama kali.
- `Stok_Sistem` **tidak diisi** siapa pun. Isinya rumus: `Stok_Awal + total Barang_Masuk − total Barang_Keluar`.
- `Satuan_2`/`Isi_Satuan_2` (dan `_3`) untuk konversi, contoh: `botol | 2000` artinya 1 botol = 2000 satuan dasar.
- `ID_Entri` adalah kunci unik setiap baris transaksi supaya kiriman ulang tidak dobel.
- Kunci `Pengaturan` yang dipakai: `Nama_Usaha`, `Nama_Outlet`, `Alamat`, `Telepon`, `Kota`, `Catatan_Kaki`, `Warna_Tema`, `Logo`, `Lead_Time_Hari`, `Stok_Untuk_Hari`.

## Migrasi data lama
Hanya saat migrasi data boleh masuk tanpa form satu per satu, dengan dua cara yang sama-sama tidak mengubah data asli:
1. **Dari file CSV** lewat menu **Database & Migrasi**: pilih file, cocokkan kolom, periksa pratinjau, lalu impor. Baris bermasalah ditandai, kode barang ganda dilewati, dan cadangan tab dibuat lebih dulu.
2. **Dengan bantuan AI** untuk Sheet yang sudah ada: pakai `PROMPT-MIGRASI-AI.md`. AI hanya membaca Sheet lama dan menulis ke spreadsheet baru.

## Untuk pengembang modul
Modul lain menambah tab sendiri dengan awalan nama modul (contoh `Kas_Harian`) dan tidak mengubah tab di atas. Lihat `PANDUAN-MODUL.md`.
