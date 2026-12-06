/* =====================================================================
   CONTOH MODUL: KAS HARIAN
   ---------------------------------------------------------------------
   Modul kecil tapi berfungsi: catat pemasukan & pengeluaran harian,
   simpan di HP (localStorage), masukkan ke antrean kirim portal, dan
   kirim ke backend sendiri (/api/kas/batch) saat tombol "Kirim hasil"
   ditekan.

   Cara pasang (pilih salah satu):
   1. Lewat manifest:  Portal.muatManifest('contoh-modul/modul.json')
   2. Langsung:        <script src="contoh-modul/keuangan.js"></script>
                       (letakkan SETELAH skrip utama portal)

   Struktur file ini: DATA (logika murni) → API (backend) → UI (render)
   → INTERAKSI → PENDAFTARAN. Ikuti pola ini untuk modul Anda.
   ===================================================================== */
(() => {
  'use strict';
  if (!window.Portal) return console.warn('[Kas Harian] window.Portal tidak ditemukan. Muat skrip ini setelah portal.');

  const ID = 'kas';
  const API_KIRIM = '/api/kas/batch';          // fungsi Rust api/kas.rs di Vercel
  const GRADASI = ['#10B981', '#0EA5E9'];
  const IKON_DOMPET = '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.3"/>';

  /* ---------------- DATA (logika murni, tanpa DOM) ---------------- */
  const ambilEntri = () => Portal.ambil(`${ID}:entri`, []);       // sama dengan ctx.ambil('entri')
  const hitungRingkas = (daftar) => daftar.reduce((r, e) => {
    if (e.jenis === 'masuk') r.masuk += e.jumlah; else r.keluar += e.jumlah;
    r.saldo = r.masuk - r.keluar;
    return r;
  }, { masuk: 0, keluar: 0, saldo: 0 });
  const rupiah = (n) => (n < 0 ? '−' : '') + 'Rp' + Math.abs(n).toLocaleString('id-ID');
  const ringkasAngka = (n) => {
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    if (a >= 1e9) return s + (a / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' M';
    if (a >= 1e6) return s + (a / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    if (a >= 1e3) return s + Math.round(a / 1e3) + ' rb';
    return s + a;
  };
  const tanggalHariIni = () => new Date().toLocaleDateString('sv-SE');   // YYYY-MM-DD (waktu lokal)
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Validasi input form → entri baru, atau pesan galat (teks). */
  function buatEntri({ jenis, jumlah, ket, tanggal }) {
    const n = Math.round(Number(String(jumlah).replace(/[^\d]/g, '')));
    if (!n || n <= 0) return 'Isi jumlah lebih dari 0';
    if (!['masuk', 'keluar'].includes(jenis)) return 'Pilih jenis transaksi';
    return {
      id: 'K' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      jenis, jumlah: n, ket: String(ket || '').trim().slice(0, 80) || (jenis === 'masuk' ? 'Pemasukan' : 'Pengeluaran'),
      tanggal: tanggal || tanggalHariIni(), dibuat: new Date().toISOString(),
    };
  }

  /* ---------------- API (backend milik modul) ---------------- */
  /** Dipanggil portal saat "Kirim hasil": items = [{id, modul, data, waktu}]. Lempar galat = item tetap di antrean. */
  async function kirimKeServer(items) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10000);
    try {
      const r = await fetch(API_KIRIM, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baris: items.map((x) => x.data) }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
    } finally { clearTimeout(t); }
  }

  /* ---------------- UI (render) ---------------- */
  const barisEntri = (e) => `<div class="li"><span class="ic" style="background:${e.jenis === 'masuk' ? '#34C759' : '#FF3B30'}">${Portal.ikon(e.jenis === 'masuk' ? 'in' : 'out')}</span>
    <span class="tx"><b>${esc(e.ket)}</b><small>${esc(e.tanggal)}</small></span>
    <span class="chip ${e.jenis === 'masuk' ? 'ok' : 'bad'}">${e.jenis === 'masuk' ? '+' : '−'}${rupiah(e.jumlah)}</span></div>`;

  function renderRingkas(el, ctx) {
    const daftar = ctx.ambil('entri', []);
    const r = hitungRingkas(daftar);
    el.innerHTML = `
      <div class="row-h"><h1 class="h1">Kas Harian</h1><span class="chip">${ctx.antrean.jumlah()} di antrean</span></div>
      <p class="lead">Catat uang masuk dan keluar. Tersimpan di HP dulu, lalu kirim ke Google Sheet.</p>
      <div class="mesh bigmesh" style="${ctx.gradasi(...GRADASI)}"><span class="lbl">Saldo kas</span><div class="n">${ringkasAngka(r.saldo)}</div><small>${rupiah(r.saldo)}</small></div>
      <div class="card sumbar">
        <div><div class="n">${rupiah(r.masuk)}</div><span class="tiny">Pemasukan</span></div>
        <div><div class="n">${rupiah(r.keluar)}</div><span class="tiny">Pengeluaran</span></div>
        <div style="margin-left:auto"><button class="btn brand lg" data-go="catat">Catat transaksi</button></div>
      </div>
      <div class="gh">TRANSAKSI TERAKHIR</div>
      <div class="list">${daftar.slice(-20).reverse().map(barisEntri).join('') || '<div class="li"><span class="tx muted">Belum ada transaksi</span></div>'}</div>
      <p class="gf">Data dikirim ke tab <b>Kas</b> di Google Sheet milikmu lewat ${API_KIRIM}.</p>`;
  }

  const HTML_CATAT = `
    <h1 class="h1">Catat Transaksi</h1>
    <p class="lead">Pemasukan atau pengeluaran kas hari ini.</p>
    <div class="gh">TRANSAKSI</div>
    <div class="list">
      <div class="li"><span class="tx"><b>Jenis</b></span><select id="kas-jenis"><option value="masuk">Pemasukan</option><option value="keluar">Pengeluaran</option></select></div>
      <div class="li"><span class="tx"><b>Jumlah (Rp)</b></span><input id="kas-jumlah" inputmode="numeric" placeholder="0" style="width:50%"></div>
      <div class="li"><span class="tx"><b>Keterangan</b></span><input id="kas-ket" placeholder="Opsional" style="width:55%" maxlength="80"></div>
      <div class="li"><span class="tx"><b>Tanggal</b></span><input id="kas-tgl" type="date"></div>
    </div>
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
      <button class="btn brand lg" id="kas-simpan">Simpan ke antrean</button>
      <button class="btn lg" data-go="ringkas">Batal</button>
    </div>
    <p class="gf">Setelah disimpan, tekan “Kirim hasil” di bawah untuk mengirim ke server.</p>`;

  /* ---------------- INTERAKSI ---------------- */
  function bacaForm(el) {
    return {
      jenis: el.querySelector('#kas-jenis').value,
      jumlah: el.querySelector('#kas-jumlah').value,
      ket: el.querySelector('#kas-ket').value,
      tanggal: el.querySelector('#kas-tgl').value,
    };
  }
  function simpanEntri(ctx, el) {
    const e = buatEntri(bacaForm(el));
    if (typeof e === 'string') return ctx.toast(e);
    ctx.simpan('entri', [...ctx.ambil('entri', []), e]);
    ctx.antrean.tambah(e.id, e);                 // muncul di "Antrean kirim" & bilah "Kirim hasil"
    ctx.toast(`${e.jenis === 'masuk' ? 'Pemasukan' : 'Pengeluaran'} ${rupiah(e.jumlah)} masuk antrean`);
    el.querySelector('#kas-jumlah').value = '';
    el.querySelector('#kas-ket').value = '';
    ctx.ke('ringkas');
  }

  /* ---------------- PENDAFTARAN ---------------- */
  Portal.daftarModul({
    id: ID,
    nama: 'Kas Harian',
    ket: 'Catat pemasukan dan pengeluaran harian. Contoh modul komunitas.',
    status: 'Aktif',
    label: 'Contoh modul',
    gradasi: GRADASI,
    ikon: IKON_DOMPET,
    beranda: 'ringkas',
    urutan: 30,
    angka: () => [ringkasAngka(hitungRingkas(ambilEntri()).saldo), 'saldo kas tercatat'],
    tampilan: {
      ringkas: { judul: 'Kas Harian', ikon: 'chart', render: renderRingkas },
      catat:   { judul: 'Catat Transaksi', ikon: 'plus', html: HTML_CATAT,
                 render: (el) => { const t = el.querySelector('#kas-tgl'); if (!t.value) t.value = tanggalHariIni(); } },
    },
    nav: [
      ['Kas Harian', [['ringkas', 'Ringkasan', 'chart'], ['catat', 'Catat Transaksi', 'plus']]],
    ],
    tab: [['ringkas', 'Ringkasan', 'chart'], ['catat', 'Catat', 'plus'], ['portal', 'Portal', 'grid']],
    menu: [],
    /* Pendengar dipasang saat modul dibuka, dilepas otomatis saat ditutup (ctx.dengar). */
    saatBuka(ctx) {
      const el = ctx.tampilanEl('catat');
      ctx.dengar(el, 'click', (ev) => { if (ev.target.closest('#kas-simpan')) simpanEntri(ctx, el); });
      ctx.dengar(el, 'keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('input')) simpanEntri(ctx, el); });
      /* perbarui angka "di antrean" setelah pengiriman */
      ctx.on('antrean:kirim', () => { if (Portal.tampilanAktif === 'ringkas') renderRingkas(ctx.tampilanEl('ringkas'), ctx); });
    },
    saatKirim: kirimKeServer,
  });
})();
