# Anti-Bug Tampilan

Jalankan langkah-langkah ini setiap kali membuat atau mengubah tampilan. Jangan serahkan hasil sebelum semuanya lolos.

## 1. Aturan desain pencegah bug
- **Bar mengambang** (header, tab bar, tombol Kirim):
  - Isi halaman diberi `padding-bottom` setinggi tab bar + 24px + `env(safe-area-inset-bottom)`.
  - Header sticky ditempel di `top:0`, tanpa celah di atasnya.
- **Jarak**: tombol yang sebaris diberi `gap` minimal 6px. Tombol tengah (+) punya `margin` sendiri.
- **Kaca beda dari kartu**: isian semi-transparan berwarna lain, `blur(20px) saturate(180%)`, kilau tepi atas, garis tepi, dan bayangan berlapis. Di belakangnya harus ada warna ambient supaya blurnya terlihat.
- **Panel dropdown di atas isi berwarna** dibuat solid, bukan kaca.
- **Kontras**: latar halaman lebih gelap daripada kartu, dan setiap kartu punya garis tepi 1px.
- **Teks panjang**: item flex diberi `min-width:0`, lalu pakai ellipsis atau biarkan teks membungkus. Jangan pakai lebar tetap untuk teks.
- **Performa**:
  - jangan pakai `filter: blur` besar (pakai radial-gradient);
  - animasi hanya `opacity` + `translate3d`;
  - tahan animasi 2 frame setelah pindah halaman;
  - listener scroll harus `passive` dan dibatasi per frame dengan rAF.
- **Animasi**: kurva `cubic-bezier(.22,1,.36,1)`, 0,45–0,6 detik, isi muncul bertahap. Sheet dan panel punya animasi tutup. Hormati `prefers-reduced-motion`.
- **Mode gelap**: setiap warna yang ditulis langsung (bukan variabel) harus punya pasangan `.dark`.

## 2. Cek otomatis
```bash
pip install playwright && playwright install chromium
python3 alat/cek_tumpuk.py /path/ke/halaman.html portal inv/dash inv/opname inv/keluar inv/barang inv/database inv/set hc/hc
```
Skrip memeriksa setiap rute di 4 ukuran layar (390, 768, 1024, 1360 px), dalam mode terang dan gelap. Yang dilaporkan:
- halaman yang melebar ke samping;
- tombol atau isian yang saling tumpuk;
- tombol yang keluar layar;
- teks yang terpotong tanpa sengaja;
- isi paling bawah yang tertutup tab bar;
- error JavaScript.

Untuk versi React/Vite: jalankan `npm run build && npx vite preview`, lalu ubah alamat `file://` di skrip menjadi `http://localhost:4173/`.

Sebelum hasil skrip dipercaya, **uji dulu bahwa pengecek bisa menangkap bug**: rusak satu CSS dengan sengaja (misalnya `margin:0 -30px` pada tombol tengah), pastikan pengecek melaporkannya, lalu kembalikan.

## 3. Cek mata (screenshot)
Skrip tidak bisa menilai estetika. Ambil screenshot lalu lihat:
- **HP 390px**: posisi atas, setelah di-scroll 150–250px, dan posisi paling bawah (tab bar di atas kartu putih).
- **Desktop 1360px**: posisi atas dan setelah di-scroll.
- **Mode gelap** di HP.
- **Panel notifikasi dan profil** dalam keadaan terbuka.
- **Animasi**: ambil frame 60, 200, dan 800 ms setelah pindah halaman. Frame terakhir harus penuh dan tidak ada yang meloncat.

Yang dicari:
- celah aneh di atas header;
- warna yang menembus kaca atau panel;
- bar yang menyaru dengan latar;
- tombol yang menempel;
- teks putih di atas latar putih.

## 4. Laporan
Sebutkan yang dicek (rute × 4 ukuran × 2 tema), jumlah masalah sebelum dan sesudah perbaikan, dan hal yang hanya dicek dengan mata.
