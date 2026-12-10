 (() => {
    const STAF = [
    { nama: 'Nico', peran: 'Part-time (6 jam)' },
    { nama: 'Rere', peran: 'Part-time (6 jam)' },
    { nama: 'Akbar', peran: 'Part-time (6 jam)' }
  ];

  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

  const PRESET_SHIFT = [
    '06:00 - 14:00 (Pagi FT)',
    '14:00 - 22:00 (Sore FT)',
    '08:00 - 14:00 (Pagi PT)',
    '16:00 - 22:00 (Sore PT)',
    '12:00 - 15:00 & 17:00 - 21:00 (Split)',
    'FLEKSIBEL',
    'LIBUR'
  ];

  const WA_TUJUAN = '6289605987710';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const ambilToken = () => new Promise((resolve) => {
    try {
      const req = indexedDB.open('keyval-store');
      req.onerror = () => resolve('');
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('keyval')) {
          db.close();
          return resolve('');
        }
        const tx = db.transaction('keyval', 'readonly');
        const g = tx.objectStore('keyval').get('session');
        g.onsuccess = () => { db.close(); resolve(g.result?.token || ''); };
        g.onerror = () => { db.close(); resolve(''); };
      };
    } catch (_) {
      resolve('');
    }
  });
  const labelMingguDefault = () => {
    const d = new Date();
    const diff = d.getDate() - d.getDay() + (d.getDay() === 0 ? -6 : 1);
    const senin = new Date(d.setDate(diff));
    return `Minggu ${senin.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`;
  };

  const gayaChip = (shift) => {
    if (shift === 'LIBUR') {
      return 'background:rgba(239,68,68,.18);color:#f87171;border:1px solid rgba(239,68,68,.35)';
    }
    if (shift === 'FLEKSIBEL') {
      return 'background:rgba(34,197,94,.18);color:#4ade80;border:1px solid rgba(34,197,94,.35)';
    }
    return '';
  };

  const buatTeksRekapWA = (minggu, jadwal) => {
    const baris = [
      `☕ *JADWAL SHIFT KOPI 116 CONDONGCATUR*`,
      `🗓️ Periode: *${minggu}*`,
      `⏰ Operasional: 06:00 – 22:00`,
      ``
    ];

    HARI.forEach((hari) => {
      baris.push(`📌 *${hari}*`);
      STAF.forEach((s) => {
        const val = jadwal?.[s.nama]?.[hari] || 'FLEKSIBEL';
        const ikon = val === 'LIBUR' ? '🔴' : val === 'FLEKSIBEL' ? '🟢' : '☕';
        baris.push(`  ${ikon} ${s.nama}: ${val}`);
      });
      baris.push(``);
    });

    baris.push(`_Toleransi overlap shift 1–2 jam. Semangat jaga bar!_ 🙌`);
    return baris.join('\n');
  };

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
    angka: () => ['3 Staf', '06:00 – 22:00'],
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
          const minggu = ctx.ambil('jadwal_periode', labelMingguDefault());
          const jadwal = ctx.ambil('jadwal_mingguan_v2', {});

          const hitungLibur = (nama) =>
            HARI.filter((h) => jadwal?.[nama]?.[h] === 'LIBUR').length;

          el.innerHTML = `
            <h1 class="h1">Jadwal Kerja Mingguan</h1>
            <p class="lead">Backup operasional 06:00 – 22:00 (toleransi overlap 1–2 jam, maks. 1 libur/minggu).</p>

            <div class="card" style="padding:16px;margin-bottom:16px">
              <div class="gh" style="margin-top:0">Atur Shift Petugas</div>

              <label class="tiny muted" style="display:block;margin-top:8px">Label Periode Minggu</label>
              <input id="sdm-minggu" type="text" value="${esc(minggu)}"
                style="width:100%;padding:10px;margin:4px 0 12px;border-radius:10px" />

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
                <div>
                  <label class="tiny muted" style="display:block;margin-bottom:4px">Petugas</label>
                  <select id="sdm-j-petugas" style="width:100%;padding:10px;border-radius:10px">
                    ${STAF.map((s) => `<option value="${esc(s.nama)}">${esc(s.nama)} (${s.peran.includes('Fulltime') ? 'FT' : 'PT'})</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="tiny muted" style="display:block;margin-bottom:4px">Hari</label>
                  <select id="sdm-j-hari" style="width:100%;padding:10px;border-radius:10px">
                    ${HARI.map((h) => `<option value="${esc(h)}">${esc(h)}</option>`).join('')}
                  </select>
                </div>
              </div>

              <label class="tiny muted" style="display:block;margin-bottom:4px">Pilihan Shift</label>
              <select id="sdm-j-shift" style="width:100%;padding:10px;margin-bottom:10px;border-radius:10px">
                ${PRESET_SHIFT.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}
              </select>

              <input id="sdm-j-custom" type="text" placeholder="Atau ketik jam custom, mis. 13:00 - 21:00"
                style="width:100%;padding:10px;margin-bottom:12px;border-radius:10px" />

              <button type="button" id="sdm-j-simpan" class="btn brand lg" style="width:100%">
                Simpan ke Jadwal & Antrean Sheets
              </button>
            </div>

            <div class="gh">Ringkasan Jadwal (${esc(minggu)})</div>
            <div class="list" style="margin-bottom:16px">
              ${STAF.map((s) => {
                const jmlLibur = hitungLibur(s.nama);
                return `
                  <div class="li" style="flex-direction:column;align-items:stretch;gap:8px">
                    <div style="display:flex;justify-content:space-between;align-items:center">
                      <div>
                        <strong>${esc(s.nama)}</strong>
                        <span class="tiny muted"> • ${esc(s.peran)}</span>
                      </div>
                      <span class="chip ${jmlLibur > 1 ? 'warn' : 'ok'}">Libur: ${jmlLibur}/1</span>
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px">
                      ${HARI.map((h) => {
                        const val = jadwal?.[s.nama]?.[h] || 'FLEKSIBEL';
                        const ringkas = val.split(' (')[0];
                        return `
                          <span class="chip" style="font-size:11px;${gayaChip(val)}">
                            <strong>${h.slice(0, 3)}:</strong>&nbsp;${esc(ringkas)}
                          </span>
                        `;
                      }).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="card" style="padding:16px">
              <div class="gh" style="margin-top:0">Bagikan Rekap WhatsApp</div>
              <p class="tiny muted" style="margin:4px 0 12px">
                Indikator otomatis: 🔴 LIBUR, 🟢 FLEKSIBEL, ☕ Jam Shift.
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" id="sdm-wa-kirim" class="btn brand lg" style="flex:1">
                  Kirim ke WA
                </button>
                <button type="button" id="sdm-wa-salin" class="btn lg" style="flex:1">
                  Salin Teks Grup
                </button>
              </div>
            </div>
          `;

          el.querySelector('#sdm-j-simpan').onclick = () => {
            const periodeBaru = el.querySelector('#sdm-minggu').value.trim() || labelMingguDefault();
            const petugas = el.querySelector('#sdm-j-petugas').value;
            const hari = el.querySelector('#sdm-j-hari').value;
            const custom = el.querySelector('#sdm-j-custom').value.trim();
            const shift = custom || el.querySelector('#sdm-j-shift').value;

            const dataBaru = JSON.parse(JSON.stringify(ctx.ambil('jadwal_mingguan_v2', {})));
            if (!dataBaru[petugas]) dataBaru[petugas] = {};

            const liburSaatIni = HARI.filter((h) => h !== hari && dataBaru[petugas][h] === 'LIBUR').length;
            if (shift === 'LIBUR' && liburSaatIni >= 1) {
              ctx.toast(`Peringatan: ${petugas} sudah punya 1 hari LIBUR di minggu ini.`);
            }

            dataBaru[petugas][hari] = shift;
            ctx.simpan('jadwal_periode', periodeBaru);
            ctx.simpan('jadwal_mingguan_v2', dataBaru);

            const idBaris = `jdw-${Date.now()}`;
            ctx.antrean.tambah(idBaris, {
              id: idBaris,
              tipe: 'jadwal',
              minggu: periodeBaru,
              petugas,
              hari,
              shift
            });

            ctx.toast(`Jadwal ${petugas} (${hari}: ${shift}) siap dikirim`);
            this.render(el, ctx);
          };

          el.querySelector('#sdm-wa-kirim').onclick = () => {
            const periodeNow = el.querySelector('#sdm-minggu').value.trim() || minggu;
            const teks = buatTeksRekapWA(periodeNow, ctx.ambil('jadwal_mingguan_v2', {}));
            window.open(`https://wa.me/${WA_TUJUAN}?text=${encodeURIComponent(teks)}`, '_blank');
          };

          el.querySelector('#sdm-wa-salin').onclick = async () => {
            const periodeNow = el.querySelector('#sdm-minggu').value.trim() || minggu;
            const teks = buatTeksRekapWA(periodeNow, ctx.ambil('jadwal_mingguan_v2', {}));
            try {
              await navigator.clipboard.writeText(teks);
              ctx.toast('Rekap jadwal WA disalin, tinggal tempel di grup!');
            } catch (_) {
              ctx.toast('Gagal menyalin otomatis, gunakan tombol Kirim ke WA.');
            }
          };
        }
      },
      absensi: {
        judul: 'Absensi',
        ikon: 'check',
        render(el, ctx) {
          if (!this._gps) {
            this._gps = { status: 'idle', lat: null, lng: null, akurasi: null, waktu: '', pesan: 'Belum diambil' };
          }
          const gps = this._gps;
          const log = ctx.ambil('log_absen', []);
          const JENIS_ABSEN = ['Jam Masuk 1', 'Jam Keluar 1', 'Jam Masuk 2', 'Jam Keluar 2'];
          const petugasDipilih = this._petugas || STAF[0].nama;
          const jenisDipilih = this._jenis || JENIS_ABSEN[0];

          const ambilGPS = (tampilkanToast = false) => {
            if (!navigator.geolocation) {
              gps.status = 'error';
              gps.pesan = 'Browser tidak mendukung GPS.';
              this.render(el, ctx);
              return;
            }
            gps.status = 'loading';
            gps.pesan = 'Mengambil lokasi GPS...';
            this.render(el, ctx);

            navigator.geolocation.getCurrentPosition(
              (pos) => {
                gps.status = 'ok';
                gps.lat = Number(pos.coords.latitude.toFixed(6));
                gps.lng = Number(pos.coords.longitude.toFixed(6));
                gps.akurasi = Math.round(pos.coords.accuracy);
                gps.waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/\./g, ':');
                gps.pesan = `${gps.lat}, ${gps.lng} (±${gps.akurasi} m)`;
                if (tampilkanToast) ctx.toast('Lokasi GPS diperbarui');
                this.render(el, ctx);
              },
              (err) => {
                gps.status = 'error';
                gps.pesan = err.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin GPS browser.' : 'Gagal mengambil lokasi GPS.';
                if (tampilkanToast) ctx.toast(gps.pesan);
                this.render(el, ctx);
              },
              { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
          };

          if (gps.status === 'idle') {
            setTimeout(() => ambilGPS(false), 0);
          }

          el.innerHTML = `
            <h1 class="h1">Absensi Harian</h1>
            <p class="lead">Pilih petugas, jenis jam absen, pastikan GPS aktif, lalu tekan Submit.</p>
            <div class="card" style="padding:16px;margin-bottom:16px">
              <div class="gh" style="margin-top:0">Pilih Petugas</div>
              <select id="sdm-petugas" style="width:100%;padding:10px;margin:8px 0 12px;border-radius:10px">
                ${STAF.map((s) => `<option value="${esc(s.nama)}" ${s.nama === petugasDipilih ? 'selected' : ''}>${esc(s.nama)} — ${esc(s.peran)}</option>`).join('')}
              </select>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:10px;background:var(--card2);margin-bottom:12px">
                <div style="min-width:0">
                  <div class="tiny muted">Lokasi GPS ${gps.waktu ? `• ${esc(gps.waktu)}` : ''}</div>
                  <div style="font-size:12.5px;font-weight:500;word-break:break-word">${esc(gps.pesan)}</div>
                </div>
                <button type="button" id="sdm-gps-refresh" class="btn" ${gps.status === 'loading' ? 'disabled' : ''}>
                  ${gps.status === 'loading' ? 'Memuat...' : 'Refresh GPS'}
                </button>
              </div>

              <div class="tiny muted" style="margin-bottom:6px">Pilih Jenis Absen</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px">
                ${JENIS_ABSEN.map((j) => `
                  <button type="button" class="btn ${j === jenisDipilih ? 'brand' : ''}" data-pilih-jenis="${esc(j)}">
                    ${esc(j)}
                  </button>
                `).join('')}
              </div>

              <button type="button" id="sdm-absen-submit" class="btn brand lg" style="width:100%" ${this._mengirim ? 'disabled' : ''}>
                ${this._mengirim ? 'Mengirim...' : `Submit (${esc(jenisDipilih)})`}
              </button>
            </div>

            <div class="gh">Riwayat Hari Ini (${log.length})</div>
            <div class="list" id="sdm-daftar-absen">
              ${log.length === 0
                ? '<div class="li"><span class="muted">Belum ada absensi tercatat.</span></div>'
                : log.slice().reverse().map((item) => `
                    <div class="li">
                      <div>
                        <strong>${esc(item.petugas)}</strong>
                        <div class="tiny muted">
                          ${esc(item.waktu)}${item.lat != null ? ` • GPS: ${esc(item.lat)}, ${esc(item.lng)}` : ''}
                        </div>
                      </div>
                      <span class="chip ${String(item.jenis).includes('Masuk') ? 'ok' : 'warn'}">${esc(item.jenis)}</span>
                    </div>
                  `).join('')
              }
            </div>
          `;

          el.querySelector('#sdm-petugas').onchange = (e) => {
            this._petugas = e.target.value;
          };

          el.onclick = async (e) => {
            if (e.target.closest('#sdm-gps-refresh')) {
              ambilGPS(true);
              return;
            }

            const btnJenis = e.target.closest('button[data-pilih-jenis]');
            if (btnJenis) {
              this._jenis = btnJenis.dataset.pilihJenis;
              this.render(el, ctx);
              return;
            }

            if (!e.target.closest('#sdm-absen-submit') || this._mengirim) return;

            const petugas = el.querySelector('#sdm-petugas').value;
            this._petugas = petugas;
            const jenis = this._jenis || JENIS_ABSEN[0];
            const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\./g, ':');
            const tanggal = new Date().toLocaleDateString('en-CA');
            const idBaris = `sdm-${Date.now()}`;
            const entri = {
              id: idBaris,
              tipe: 'absensi',
              petugas,
              jenis,
              waktu,
              tanggal,
              ...(gps.lat != null ? { lat: gps.lat, lng: gps.lng, akurasi: gps.akurasi } : {})
            };

            const baru = [...ctx.ambil('log_absen', []), entri];
            ctx.simpan('log_absen', baru);
            this._mengirim = true;
            this.render(el, ctx);

            try {
              const token = localStorage.getItem('portal:token') || localStorage.getItem('so_token') || '';
              const r = await fetch('/api/db?f=sdm', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { 'Authorization': 'Bearer ' + token } : {})
                },
                body: JSON.stringify({ baris: [entri] })
              });
              if (!r.ok) throw new Error('HTTP ' + r.status);
              ctx.toast(`${jenis} ${petugas} (${waktu}) berhasil dikirim`);
            } catch (_) {
              ctx.antrean.tambah(idBaris, entri);
              ctx.toast(`${jenis} ${petugas} (${waktu}) masuk antrean (tekan Kirim hasil)`);
            } finally {
              this._mengirim = false;
              this.render(el, ctx);
            }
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
      const token = await ambilToken();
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
