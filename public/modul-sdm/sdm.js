(() => {
  const STAF = [
    { nama: 'Sadam', peran: 'Fulltime (8 jam)' },
    { nama: 'Nico', peran: 'Fulltime (8 jam)' },
    { nama: 'Akbar', peran: 'Parttime (6 jam)' },
    { nama: 'Rere', peran: 'Parttime (6 jam)' }
  ];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  Portal.daftarModul({
    id: 'sdm-lengkap',
    nama: 'SDM & Kepegawaian',
    ket: 'Jadwal shift, absensi harian, dan pengajuan izin.',
    status: 'Aktif',
    label: 'Kopi 116 Condongcatur',
    mesh: 'g-violet',
    ikon: 'people',
    beranda: 'jadwal',
    urutan: 25,
    angka: () => ['4 Staf', '06:00 – 22:00'],
    nav: [
      ['SDM & Kepegawaian', [
        ['jadwal', 'Jadwal kerja', 'cal'],
        ['absensi', 'Absensi', 'check'],
        ['pengajuan', 'Pengajuan', 'doc']
      ]]
    ],
    tampilan: {
      jadwal: {
        judul: 'Jadwal Kerja',
        ikon: 'cal',
        render(el, ctx) {
          const tersimpan = ctx.ambil('jadwal_mingguan', {});
          el.innerHTML = `
            <h1 class="h1">Jadwal Kerja</h1>
            <p class="lead">Operasional 06:00 – 22:00 (toleransi overlap 1–2 jam).</p>
            <div class="gh">Tim Operasional</div>
            <div class="list">
              ${STAF.map((s) => `
                <div class="li">
                  <div>
                    <strong>${esc(s.nama)}</strong>
                    <div class="tiny muted">${esc(s.peran)}</div>
                  </div>
                  <span class="chip ok">${esc(tersimpan[s.nama] || 'Siap Shift')}</span>
                </div>
              `).join('')}
            </div>
            <p class="gf">Atur pembagian shift pagi/sore dan rekap WhatsApp dari sini.</p>
          `;
        }
      },
      absensi: {
        judul: 'Absensi',
        ikon: 'check',
        render(el, ctx) {
          const log = ctx.ambil('log_absen', []);
          el.innerHTML = `
            <h1 class="h1">Absensi Harian</h1>
            <p class="lead">Catat jam masuk & pulang tanpa batas GPS ketat.</p>
            <div class="card" style="padding:16px;margin-bottom:16px">
              <div class="gh" style="margin-top:0">Pilih Petugas</div>
              <select id="sdm-petugas" style="width:100%;padding:10px;margin:8px 0 12px;border-radius:10px">
                ${STAF.map((s) => `<option value="${esc(s.nama)}">${esc(s.nama)} — ${esc(s.peran)}</option>`).join('')}
              </select>
              <div style="display:flex;gap:8px">
                <button type="button" class="btn brand lg" data-aksi="Masuk" style="flex:1">Jam Masuk</button>
                <button type="button" class="btn lg" data-aksi="Pulang" style="flex:1">Jam Pulang</button>
              </div>
            </div>
            <div class="gh">Riwayat Hari Ini (${log.length})</div>
            <div class="list" id="sdm-daftar-absen">
              ${log.length === 0
                ? '<div class="li"><span class="muted">Belum ada absensi tercatat.</span></div>'
                : log.slice().reverse().map((item) => `
                    <div class="li">
                      <div>
                        <strong>${esc(item.petugas)}</strong>
                        <div class="tiny muted">${esc(item.waktu)}</div>
                      </div>
                      <span class="chip ${item.jenis === 'Masuk' ? 'ok' : 'warn'}">${esc(item.jenis)}</span>
                    </div>
                  `).join('')
              }
            </div>
          `;

          el.onclick = (e) => {
            const btn = e.target.closest('button[data-aksi]');
            if (!btn) return;
            const petugas = el.querySelector('#sdm-petugas').value;
            const jenis = btn.dataset.aksi;
            const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            const idBaris = `sdm-${Date.now()}`;
            const entri = { id: idBaris, tipe: 'absensi', petugas, jenis, waktu, tanggal: new Date().toISOString().slice(0, 10) };

            const baru = [...ctx.ambil('log_absen', []), entri];
            ctx.simpan('log_absen', baru);
            ctx.antrean.tambah(idBaris, entri);
            ctx.toast(`Absen ${jenis} ${petugas} (${waktu}) tersimpan`);
            this.render(el, ctx);
          };
        }
      },
      pengajuan: {
        judul: 'Pengajuan',
        ikon: 'doc',
        html: `
          <h1 class="h1">Pengajuan Izin & Tukar Shift</h1>
          <p class="lead">Catat izin libur mingguan (maks. 1 hari) atau tukar jadwal.</p>
          <div class="card" style="padding:16px">
            <p class="muted">Formulir pengajuan siap dihubungkan ke Google Sheets.</p>
          </div>
        `
      }
    },
    async saatKirim(items) {
      const token = localStorage.getItem('portal:token') || localStorage.getItem('so_token') || '';
      const r = await fetch('/api/db?f=sdm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': 'Bearer ' + token } : {})
        },
        body: JSON.stringify({ baris: items.map((x) => x.data) })
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
    }
  });
})();
