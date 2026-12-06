/* =====================================================================
   CONTOH WIDGET: KUTIPAN HARIAN
   Widget kecil tanpa internet. Kutipan berganti setiap hari.
   Pasang: Portal.muatManifest('contoh-modul/modul.json') atau
           <script src="contoh-modul/widget-kutipan.js"></script>
   ===================================================================== */
(() => {
  'use strict';
  if (!window.Portal) return console.warn('[Kutipan] window.Portal tidak ditemukan.');

  /* DATA */
  const KUTIPAN = [
    'Catat hari ini, putuskan besok dengan data.',
    'Stok yang dihitung rutin jarang bikin kaget.',
    'Pelanggan ingat pelayanan, bukan hanya harga.',
    'Uang kecil yang dicatat lebih aman dari uang besar yang dilupakan.',
    'Rapikan satu rak hari ini, gudang rapi minggu depan.',
    'Usaha kecil tumbuh dari kebiasaan kecil yang konsisten.',
    'Kirim data sebelum pulang, tidur lebih tenang.',
  ];
  const hariKe = (d) => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const kutipanHariIni = (d = new Date()) => KUTIPAN[hariKe(d) % KUTIPAN.length];

  /* UI */
  function muat(el) {
    el.innerHTML = `<div class="wh"><span class="muted">Kutipan hari ini</span><span class="chip">💡</span></div>
      <p class="ttl" style="margin-top:auto;line-height:1.35;font-size:17px">“${kutipanHariIni()}”</p>
      <div class="src">Contoh widget komunitas · tanpa internet</div>`;
  }

  /* PENDAFTARAN */
  Portal.daftarWidget({ id: 'wKutipan', judul: 'Kutipan hari ini', kelas: 'card wcard glass', urutan: 50, muat });
})();
