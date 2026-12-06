# Panduan Membuat Modul & Widget — Portal Operasional

Portal Operasional bersifat **sumber terbuka dan gratis**. Pemilik hanya membangun modul **Persediaan**. Siapa pun bisa menambah modul baru (Keuangan, Produksi, SDM versi lengkap, dan lainnya) serta widget, **tanpa mengubah kode inti** `portal-operasional.html`.

Versi API: `Portal.versi` → `"1.0.0"`.

---

## 1. Konsep

```
Portal (halaman depan, #portal)
 ├── Modul      → kartu di portal + menu samping + tab bawah (HP) + menu "Lainnya"
 │    └── Tampilan → satu halaman di dalam modul (<section class="view">)
 └── Widget     → kartu kecil di bagian "Info Cepat" portal
```

- **Modul** punya `id` unik (misal `keuangan`). Alamat halaman: `#keuangan/ringkas`.
- **Tampilan** adalah halaman di dalam modul. Portal membuat `<section class="view" data-view="keuangan:ringkas">` di dalam `main.content`. Awalan `idModul:` mencegah bentrok nama antarmodul.
- **Widget** adalah kartu di portal yang memuat data sendiri (cuaca, kurs, kutipan, dan lain-lain).
- Brand (nama usaha, logo, warna), mode gelap, akun, dan **antrean kirim** dipakai bersama oleh semua modul.

Di dalam berkas HTML, kode dibagi menjadi bagian berkomentar:
`INTI PORTAL` · `API MODUL` · `API WIDGET` · `MODUL BAWAAN: PERSEDIAAN` · `MODUL BAWAAN: SDM (KERANGKA)` · `WIDGET BAWAAN` · `MULAI`.
Dua modul bawaan juga didaftarkan lewat `Portal.daftarModul`, sama seperti modul Anda. Jadi ada satu jalur kode untuk semua modul.

---

## 2. Mulai cepat (5 langkah)

1. **Buat berkas** `modul-saya/produksi.js`, lalu bungkus kodenya dalam fungsi `(() => { ... })();`.
2. **Daftarkan modul**:
   ```js
   Portal.daftarModul({
     id: 'produksi', nama: 'Produksi', ket: 'Catat hasil produksi harian.',
     gradasi: ['#F59E0B', '#EF4444'], ikon: 'box', beranda: 'hari-ini',
     tampilan: {
       'hari-ini': { judul: 'Produksi Hari Ini', html: '<h1 class="h1">Produksi</h1><p class="lead">Halo!</p>' },
     },
   });
   ```
3. **Buat manifest** `modul-saya/modul.json`:
   ```json
   { "skrip": "produksi.js" }
   ```
4. **Pasang** dengan salah satu cara berikut:
   - salin isi manifest ke `modul.json` di samping `portal-operasional.html` (otomatis dibaca saat halaman dibuka lewat http/https), atau
   - isi tag `<script type="application/json" id="portal-modul">` di HTML: `[{"skrip":"modul-saya/produksi.js"}]`, atau
   - dari konsol atau skrip lain: `Portal.muatManifest('modul-saya/modul.json')`.
5. **Buka portal**. Kartu "Produksi" muncul, lalu ketuk kartunya. Periksa konsol: setiap kesalahan definisi muncul sebagai `console.warn` berawalan `[Portal]`.

Contoh lengkap yang berfungsi ada di `contoh-modul/keuangan.js` (modul *Kas Harian*), `contoh-modul/widget-kutipan.js`, dan `contoh-modul/modul.json`. Contoh-contoh ini **tidak dimuat bawaan**.

---

## 3. Referensi `Portal.daftarModul(def)`

Mengembalikan `true` jika berhasil. Jika gagal, fungsi mengembalikan `false` dan menulis `console.warn` yang menjelaskan alasannya. Halaman tidak pernah crash karenanya.

| Field | Wajib | Tipe | Keterangan |
|---|---|---|---|
| `id` | ✔ | teks | Huruf kecil/angka/`-`, diawali huruf, maks. 32 karakter. Tidak boleh `portal`, `menu`, `scan`, atau id yang sudah ada. |
| `nama` | ✔ | teks | Nama di kartu, sakelar samping, dan judul. |
| `ket` | | teks | Deskripsi singkat di kartu portal. |
| `status` | | `'Aktif'` \| `'Kerangka'` | Bawaan `'Aktif'`. `Kerangka` menampilkan lencana "Kerangka" dan tombol "Lihat kerangka". |
| `label` | | teks | Teks kecil di kiri bawah kartu. Bawaan: "Modul tambahan" atau "Dikembangkan komunitas". |
| `gradasi` | | `[warna1, warna2]` | Membuat gradasi mesh kartu dan warna ikon sakelar. |
| `mesh` | | teks | Pilihan lain: kelas mesh bawaan (`g-brand`, `g-green`, `g-sun`, `g-pink`, `g-violet`, `g-sky`). Tanpa `gradasi`/`mesh`, modul memakai `g-brand`. |
| `ikon` | | teks | Kunci ikon bawaan (`box people chart clip out in cart doc gear scan dots grid cal pin file check arrow plus`) **atau** path SVG mentah, misalnya `'<path d="..."/>'` (viewBox 24×24, bergaris). |
| `beranda` | | id tampilan | Halaman pertama saat modul dibuka. Bawaan: tampilan pertama. |
| `angka` | | `() => [nilai, label]` atau `[nilai, label]` | Angka besar di kartu portal. Buat ringan karena dipanggil setiap kali portal tampil. |
| `tampilan` | ✔* | objek | `{ idTampilan: { judul, html?, render?, ikon? } }`. Lihat di bawah. (*Modul bawaan boleh memakai `<section>` statis.) |
| `nav` | | array | Menu samping: `[["Judul bagian", [[idTampilan, "Label", "ikon", opsi?], ...]], ...]`. `opsi`: `'slot'` (abu-abu, "Kosong") atau `'q'` (penanda jumlah antrean). Bawaan: semua tampilan. |
| `tab` | | array | Tab bawah HP: `[[idTampilan, "Label", "ikon"], ...]`. Id khusus: `'portal'` (kembali ke portal), `'menu'` (membuka menu), `['tambah']` (tombol + di tengah, membuka Aksi cepat), `['scan']` (tombol pindai). Bawaan: 3 tampilan pertama + Portal. |
| `menu` | | array | Isi lembar "Menu": `[[idTampilan, "Label", "ikon", "#warna"], ...]`. |
| `tombolKirim` | | boolean | Menampilkan bilah "Kirim hasil" saat antrean berisi. Bawaan `true`. |
| `urutan` | | angka | Urutan kartu di portal (Persediaan 10, SDM 20). Bawaan 100. |
| `saatBuka(ctx)` | | fungsi | Dipanggil saat modul dibuka. Boleh **mengembalikan fungsi pembersih**. |
| `saatTutup(ctx)` | | fungsi | Dipanggil saat pindah modul atau kembali ke portal. |
| `saatKirim(items, ctx)` | | fungsi async | Mengirim item antrean milik modul ini ke server. Lihat bagian 7. |
| `skrip` | | URL | **Hanya di manifest**: modul "stub" yang skripnya baru dimuat saat kartu diketuk. |

### Tampilan

```js
tampilan: {
  ringkas: { judul: 'Ringkasan', ikon: 'chart', render(el, ctx) { el.innerHTML = '...'; } },
  catat:   { judul: 'Catat', html: '<h1 class="h1">Catat</h1>...', render(el, ctx) { /* opsional */ } },
}
```

- `html` dimasukkan **sekali** saat modul didaftarkan.
- `render(el, ctx)` dipanggil **setiap kali** tampilan dibuka. `el` adalah `<section>` milik tampilan itu. Fungsi ini boleh `async`: selama menunggu, portal menampilkan kerangka (skeleton) jika section masih kosong. Jika gagal, portal menampilkan pesan "Tampilan ini gagal dimuat." beserta tombol "Coba lagi".
- Gunakan `data-go="idTampilan"` pada tombol untuk berpindah tampilan (tanpa awalan modul), `data-toast="pesan"` untuk menampilkan notifikasi, dan `data-portal` untuk kembali ke portal.
- Pakai kelas CSS yang sudah ada agar tampilan seragam: `h1`, `lead`, `gh` (judul grup), `list` + `li` (daftar ala iOS), `card`, `chip ok|bad|warn`, `btn brand lg`, `mesh bigmesh`, `sumbar`, `gf` (catatan kaki), `tiny`, `muted`.

---

## 4. Referensi `Portal.daftarWidget(def)`

| Field | Wajib | Keterangan |
|---|---|---|
| `id` | ✔ | Unik, juga dipakai sebagai id elemen (misal `wKutipan`). |
| `judul` | | Nama widget (untuk daftar `Portal.widget()`). |
| `kelas` | | Kelas kartu. Bawaan `'card wcard glass'`. Pilihan berwarna: `'mesh g-sky wcard'`. |
| `muat(el, ctx)` | ✔ | Mengisi `el`. Boleh `async`. Boleh **mengembalikan fungsi pembersih** (dipanggil saat portal ditinggalkan). |
| `perbarui(el, ctx)` | | Dipanggil setiap `interval`. Bawaan: `muat`. |
| `interval` | | Milidetik (min. 250). Hanya berjalan selama portal tampil. |
| `urutan` | | Posisi di grid (Cuaca 10, Jam 20, Libur 30, Kurs 40). Bawaan 100. |

Widget **dimuat malas**: baru dijalankan saat portal tampil **dan** kartunya terlihat di layar (IntersectionObserver). Widget biasa dimuat sekali. Widget dengan `interval` atau fungsi pembersih dijalankan ulang setiap kali portal dibuka.

Helper khusus widget: `ctx.el`, `ctx.kerangka(n)` (HTML skeleton), `ctx.gagal('Sumber')` (pesan "Tidak bisa memuat data" + tombol Coba lagi), `ctx.muatUlang()`.

---

## 5. Manifest (`modul.json`)

Manifest berupa objek, array berisi beberapa manifest, atau satu definisi modul (objek dengan `id`).

```json
{
  "nama": "Paket Keuangan",
  "versi": "1.0.0",
  "penulis": "Nama Anda",
  "modul": [
    {
      "id": "kas", "nama": "Kas Harian", "ket": "Catat pemasukan dan pengeluaran.",
      "gradasi": ["#10B981", "#0EA5E9"], "ikon": "chart",
      "angka": ["Kas", "ketuk untuk membuka"],
      "skrip": "keuangan.js"
    }
  ],
  "widget": [],
  "skrip": ["widget-kutipan.js"]
}
```

- `modul[]` berisi entri dengan `skrip` tetapi tanpa `tampilan`/`nav`. Entri seperti ini menjadi **modul stub**: kartu langsung tampil, sedangkan skrip baru diunduh saat kartu diketuk. Skrip itu wajib memanggil `Portal.daftarModul` dengan **id yang sama**.
- `modul[]` juga boleh berisi definisi lengkap berbasis `html` (tanpa fungsi, karena JSON tidak bisa memuat fungsi).
- `skrip` (teks atau array) dimuat **langsung**. Pakai ini untuk widget.
- `widget[]` di JSON hampir selalu butuh `muat` (fungsi), jadi daftarkan widget dari skrip.
- URL relatif dihitung dari lokasi berkas manifest.

Portal mencari manifest di tiga tempat:
1. `<script type="application/json" id="portal-modul">[]</script>` di HTML (dibaca saat mulai).
2. `modul.json` di samping halaman. File ini hanya dicoba jika halaman dibuka lewat `http(s)://`; jika tidak ada, portal diam saja.
3. `Portal.muatManifest(urlAtauObjek)` kapan saja. Fungsi ini mengembalikan `Promise<boolean>`.

> Membuka halaman lewat `file://` tidak bisa mengambil JSON (aturan browser). Untuk uji lokal, jalankan `python3 -m http.server`, atau tulis manifest sebagai objek langsung di `#portal-modul`.

---

## 6. Peristiwa (`Portal.on(nama, fn)` → mengembalikan fungsi pelepas)

| Peristiwa | Data | Kapan |
|---|---|---|
| `modul:buka` | `{ modul, tampilan }` | Modul (atau `'portal'`) dibuka. |
| `tampilan:tampil` | `{ modul, tampilan, el }` | Sebuah tampilan ditampilkan. |
| `tema:ganti` | `{ gelap }` | Mode gelap/terang berubah. |
| `brand:ganti` | salinan brand `{ name, c1, c2, logo }` | Brand diubah di Pengaturan. |
| `antrean:kirim` | `{ jumlah, gagal, item }` | Selesai menekan "Kirim hasil". |
| `antrean:ubah` | `{ jumlah }` | Isi antrean berubah. |
| `modul:daftar` / `widget:daftar` | `{ modul }` / `{ widget }` | Modul/widget baru terdaftar. |
| `cari` | `{ kata, modul }` | Kotak cari di bilah atas diketik (debounce 250 ms). |

`Portal.emit(nama, data)` boleh dipakai untuk peristiwa modul Anda sendiri. Beri nama berawalan id modul, misal `kas:simpan`.

---

## 7. Helper & konteks (`ctx`)

Semua fungsi `saatBuka`, `render`, `saatKirim`, dan `muat` menerima `ctx`. Sebagian besar helper juga tersedia di `window.Portal`.

| Helper | Keterangan |
|---|---|
| `toast(pesan)` | Notifikasi singkat di atas layar. |
| `simpan(kunci, nilai)` / `ambil(kunci, bawaan)` | Penyimpanan lokal (JSON). Di `ctx` modul, kunci otomatis diberi awalan id modul. Di `Portal`, awalannya `portal:`. |
| `antrean.tambah(id, data)` | Memasukkan item ke antrean kirim (id sama = ditimpa). Mengembalikan jumlah total. |
| `antrean.jumlah()` / `antrean.daftar()` / `antrean.hapus(id)` | Jumlah, isi, atau hapus item milik modul ini. Di `Portal.antrean`, fungsi `jumlah()`/`daftar()` tanpa argumen mencakup semua modul, dan ada tambahan `kirim()`. |
| `saatKirim(fn)` | Memasang pengirim untuk item modul ini. `Portal.saatKirim(fn)` (global) menerima semua item `(items, idModul)`. |
| `buka(idModul, tampilan?)` / `ke(tampilan)` | Berpindah modul atau tampilan. |
| `ambilJSON(url)` | `fetch` JSON dengan batas waktu 7 detik. Melempar galat jika gagal. |
| `brand` | Salinan brand (hanya-baca). |
| `ikon(kunci, atribut?)` | String `<svg>` dari ikon bawaan atau path mentah. `Portal.daftarIkon(kunci, path)` menambah ikon baru. |
| `gradasi(w1, w2)` | Nilai `style` untuk `class="mesh"` dengan dua warna. |
| `jeda(fn, ms)` | Debounce. |
| `on(ev, fn)` | Jika dipanggil saat modul terbuka, otomatis dilepas saat modul ditutup. Di widget, selalu dilepas saat portal ditinggalkan. |
| `interval(fn, ms)` / `dengar(target, ev, fn)` / `bersihkan(fn)` | Interval, pendengar DOM, atau pembersih yang **otomatis dibersihkan** saat modul ditutup atau portal ditinggalkan. |
| `tampilanEl(id)` | Elemen `<section>` tampilan modul ini. |
| `modul` / `widget`, `versi` | Id pemilik konteks dan versi portal. |

Hanya di `Portal`: `daftarModul`, `daftarWidget`, `muatManifest`, `muatSkrip(url)`, `muatUlangWidget(id)`, `modul()` (daftar modul), `widget()`, `modulAktif`, `tampilanAktif`, `emit`, `off`.

---

## 8. Mengirim data ke backend sendiri

Polanya sama dengan aplikasi stock opname yang sudah ada (`/api/so/batch` untuk opname, `/api/transaksi/batch` untuk barang keluar):

1. **Di HP**: setiap simpan, panggil `ctx.antrean.tambah(id, data)`. Item tersimpan di antrean, dan bilah **"Kirim hasil"** muncul.
2. **Saat "Kirim hasil" ditekan**: portal mengelompokkan item per modul lalu memanggil `saatKirim(items, ctx)` milik modul.
   - Jika fungsi selesai tanpa galat, item dihapus dari antrean.
   - Jika fungsi **melempar galat**, item **tetap** di antrean dan pengguna melihat "… gagal. Coba lagi nanti."
   - Jika modul tidak punya `saatKirim`, pengiriman hanya disimulasikan dan item dianggap terkirim.
3. **Di server**: buat fungsi Rust `api/<modul>/batch.rs` (atau `api/<modul>.rs` dengan router axum) di Vercel. Fungsi ini menerima `{ "baris": [...] }`, memvalidasinya, lalu menambahkan baris ke **tab Google Sheet milik pengguna** (misal tab `Kas`) memakai akun layanan yang sama dengan modul Persediaan.

```js
saatKirim: async (items, ctx) => {
  const r = await fetch('/api/kas/batch', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baris: items.map(x => x.data) }),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);   // item tetap di antrean
}
```

Saran: buat endpoint **idempoten**. Kirim `id` unik per baris agar pengiriman ulang tidak membuat data ganda. Tab Sheet sebaiknya diberi kolom `id`, `waktu`, `petugas`, lalu data modul.

> Catatan: saat ini antrean berada di memori. Item hilang jika halaman dimuat ulang sebelum dikirim. Simpan juga datanya dengan `ctx.simpan` (seperti contoh Kas Harian) jika perlu.

---

## 9. Aturan arsitektur & performa

Ikuti aturan yang sama dengan inti portal:

**Bersih & modular**
- Pisahkan kode menjadi **DATA/logika** (fungsi murni tanpa DOM), **API** (fetch ke server), dan **UI** (fungsi render), lalu tutup dengan **PENDAFTARAN**. Lihat `contoh-modul/keuangan.js`.
- Buat fungsi kecil dengan satu tugas dan nama yang jelas dalam Bahasa Indonesia. Hindari abstraksi yang tidak perlu.
- Tanpa pustaka eksternal. Cukup JavaScript modern.

**Cepat & tanpa lag**
- **Render ulang seperlunya.** Perbarui satu baris atau satu daftar yang berubah, bukan seluruh halaman. Contoh di Persediaan: tombol +/- opname hanya mengganti barisnya, sedangkan Ringkasan dirender ulang saat dibuka.
- Jangan melakukan perhitungan berat di dalam `render` atau `angka()`. Hitung sekali, lalu simpan hasilnya.
- **Debounce** input pencarian (`ctx.jeda(fn, 150)`).
- Listener scroll harus `{ passive: true }` dan dibatasi dengan `requestAnimationFrame`.
- Muat skrip modul **saat dibutuhkan**: pakai modul stub di manifest (`skrip` per modul).
- Widget otomatis dimuat malas. Jangan memanggil `fetch` di luar `muat`.

**Tanpa kebocoran memori**
- Pasang interval atau pendengar lewat `ctx.interval`, `ctx.dengar`, atau `ctx.on` di dalam `saatBuka` atau `muat`. Semuanya otomatis dilepas.
- Jika memasang sesuatu sendiri, kembalikan fungsi pembersih dari `saatBuka`/`muat`, atau pakai `saatTutup`.
- Utamakan delegasi event pada `<section>` tampilan daripada memasang listener di setiap tombol.

**Kualitas & keamanan**
- Setiap jalur async perlu `try/catch` dan status memuat yang ringan (`ctx.kerangka(n)`, teks "Memuat…").
- Pengguna harus mendapat pesan yang jelas saat gagal (`ctx.toast`, `ctx.gagal`).
- **Escape** teks dari pengguna sebelum dimasukkan ke `innerHTML`.

---

## 10. Aturan penamaan

- `id` modul: huruf kecil dan pendek, misal `kas`, `produksi`, `sdm-absen`.
- Id tampilan: huruf kecil/angka/`-` (`ringkas`, `catat-baru`). Alamatnya menjadi `#idModul/idTampilan`.
- Id elemen HTML di tampilan Anda **wajib** diberi awalan id modul (`kas-jumlah`), karena semua tampilan berbagi satu dokumen.
- Kunci penyimpanan otomatis diberi awalan, jadi cukup tulis `ctx.simpan('entri', ...)`.
- Peristiwa buatan sendiri memakai awalan id modul: `kas:simpan`.
- Endpoint: `/api/<idModul>/...`. Tab Google Sheet dinamai jelas, misal `Kas`.
- Kelas CSS baru (jika terpaksa) juga diberi awalan id modul (`.kas-...`). Utamakan kelas yang sudah ada.

---

## 11. Daftar periksa sebelum membagikan modul

- [ ] Konsol bersih: tidak ada `console.warn [Portal]` atau galat saat modul didaftarkan, dibuka, dan ditutup.
- [ ] Sudah dicoba di layar lebar (≥1360 px) dan HP (390 px), dalam mode terang **dan** gelap.
- [ ] Hanya memakai kelas CSS yang ada. Warna diambil dari variabel (`var(--ink)`, `var(--card)`, `var(--brand)`).
- [ ] Teks yang tampil ke pengguna berbahasa Indonesia.
- [ ] `saatKirim` melempar galat bila server gagal, dan endpoint aman dari pengiriman ganda.
- [ ] Interval dan listener dibersihkan (cek: buka lalu tutup modul berkali-kali, angka interval tidak bertambah).
- [ ] Input pengguna di-escape. Tidak ada `eval` dan tidak memuat skrip dari pihak ketiga.
- [ ] Ada `modul.json` dengan `nama`, `versi`, `penulis`, serta README singkat berisi struktur tab Sheet dan endpoint.
- [ ] Modul tetap bisa dipakai tanpa internet (data disimpan dulu di HP).

---

## 12. Catatan keamanan

Skrip modul berjalan dengan **hak penuh** di halaman portal: skrip itu bisa membaca data di HP dan memanggil API atas nama pengguna.

- Hanya muat modul dan manifest dari **sumber tepercaya**, sebaiknya disalin ke repositori atau domain Anda sendiri. Jangan langsung menautkan URL milik orang lain.
- Baca kodenya sebelum dipasang dan kunci versinya (jangan memakai URL yang isinya bisa berubah sewaktu-waktu).
- Jangan menaruh kunci rahasia (akun layanan Google, token) di JavaScript. Simpan kunci di server (variabel lingkungan Vercel).
- Validasi ulang semua data di server Rust. Jangan pernah percaya data dari HP.
