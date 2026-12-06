# Prompt AI: Rapikan Google Sheet Lama ke Template Database

Pakai prompt ini kalau kamu **sudah punya data di Google Sheet sendiri** dan ingin memindahkannya ke template database Portal Operasional.

## Cara pakai
1. Buka asisten AI yang bisa tersambung ke Google Drive/Sheets (misalnya Claude dengan konektor Google Drive).
2. Salin seluruh prompt di bawah, ganti `[TEMPEL LINK]` dengan link Sheet lamamu, lalu kirim.
3. AI akan menunjukkan **RENCANA** dulu. Periksa pemetaannya, lalu balas `LANJUT`.
4. Hasilnya ada di **spreadsheet baru**. Sheet lamamu tetap utuh.
5. Bagikan spreadsheet baru ke email akun layanan Google aplikasi (sebagai Editor), masukkan ID-nya di pengaturan Vercel, lalu buka **Database & Migrasi → Periksa & siapkan database**.

> Kalau AI tidak bisa membuat spreadsheet, ia akan membuat file CSV per tab. Unggah file itu lewat **Database & Migrasi → Migrasi dari file lama**.

## Prompt

```text
Kamu adalah asisten migrasi data. Pindahkan data dari Google Sheet lama saya ke TEMPLATE DATABASE "Portal Operasional" di bawah, TANPA mengubah Sheet lama sedikit pun.

ATURAN KESELAMATAN (WAJIB, JANGAN DILANGGAR)
1. Sheet lama HANYA DIBACA. Jangan mengedit, menghapus, mengurutkan, memfilter permanen, mengganti nama, memindah, atau memformat apa pun di Sheet lama.
2. Semua hasil ditulis ke spreadsheet BARU bernama "Portal Operasional - Database (migrasi TANGGAL-HARI-INI)". Jangan menulis ke file lain.
3. Sebelum menulis apa pun, tunjukkan dulu RENCANA: tab dan kolom sumber yang kamu baca, pemetaan ke kolom template, contoh 5 baris hasil per tab, dan daftar masalah. Lalu TUNGGU sampai saya menjawab "LANJUT".
4. Jangan mengarang data. Kalau data tidak ada, biarkan sel kosong dan catat di tab Laporan_Migrasi.
5. Jangan membuang baris. Baris bermasalah tetap dipindah, lalu dicatat di Laporan_Migrasi.
6. Kolom Stok_Sistem JANGAN diisi (dihitung aplikasi). Stok saat ini dimasukkan ke Stok_Awal.
7. Angka ditulis sebagai angka murni (tanpa "Rp", tanpa titik ribuan). Waktu ditulis YYYY-MM-DD HH:mm:ss, tanggal YYYY-MM-DD.
8. Aktif diisi YA atau TIDAK. PIN dan No_WA ditulis sebagai teks supaya angka 0 di depan tidak hilang. No_WA diawali 62.
9. SKU harus unik. Kalau ada SKU ganda, jangan digabung; catat di Laporan_Migrasi.
10. ID_Entri diisi "MIGRASI-<nama tab>-<nomor baris sumber>".

TEMPLATE (nama tab dan judul kolom baris 1 harus PERSIS seperti ini)
- Master_Barang: SKU, Nama_Barang, Satuan, Stok_Sistem, Kategori, Stok_Awal, Batas_Min, Aktif, Satuan_2, Isi_Satuan_2, Satuan_3, Isi_Satuan_3, Harga_Beli
- Log_SO: Timestamp, Petugas, SKU, Nama_Barang, Qty_Fisik, Lokasi_Rak, Satuan, Stok_Sistem, Selisih, Catatan, ID_Entri
- Barang_Masuk: Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Diterima_Dari, Keterangan, Catatan_Item, ID_Entri, Tujuan_Ref
- Barang_Keluar: Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Dikirim_Ke, Keterangan, Catatan_Item, ID_Entri, Tujuan_Ref
- Order_Gudang: Timestamp, Tanggal, No_Dokumen, Petugas, SKU, Nama_Barang, Satuan, Qty, Supplier_Tujuan, Keterangan, Catatan_Item, ID_Entri, Tujuan_Ref
- Petugas: Nama, PIN, Aktif
- Supplier: Nama, No_WA, Keterangan, Aktif
- Pengaturan: Kunci, Nilai
- Log_Hapus: Waktu_Hapus, Petugas, Tab, ID_Entri, Alasan, Isi_Data
- Laporan_Migrasi: Tab_Sumber, Baris_Sumber, Tab_Tujuan, Status, Catatan

Isi Pengaturan (kolom Kunci): Nama_Usaha, Nama_Outlet, Alamat, Telepon, Kota, Catatan_Kaki, Lead_Time_Hari, Stok_Untuk_Hari.

LANGKAH
1. Baca struktur Sheet lama: daftar tab, judul kolom, jumlah baris, contoh isi.
2. Buat pemetaan kolom lama ke kolom template. Jelaskan kolom yang tidak dipakai.
3. Tampilkan RENCANA (aturan 3) dan TUNGGU jawaban "LANJUT".
4. Buat spreadsheet baru, buat semua tab template beserta judul kolomnya.
5. Salin dan rapikan data sesuai aturan.
6. Isi Laporan_Migrasi, lalu cek ulang: jumlah baris sumber = jumlah baris hasil + yang dicatat, SKU unik, tidak ada sel #ERROR.
7. Beri saya link spreadsheet baru dan ringkasan hasilnya.

Kalau kamu tidak bisa membuat spreadsheet baru, buatkan saja satu file CSV per tab template supaya bisa saya unggah lewat menu Database & Migrasi di aplikasi.

Link Sheet lama saya: [TEMPEL LINK]
```
