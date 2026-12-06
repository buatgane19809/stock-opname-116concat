 (() => {
  const STAF = [
    { nama: 'Sadam', peran: 'Full Time (8j)', short: 'FT • 8j' },
    { nama: 'Nico', peran: 'Full Time (8j)', short: 'FT • 8j' },
    { nama: 'Akbar', peran: 'Part Time (6j)', short: 'PT • 6j' },
    { nama: 'Rere', peran: 'Part Time (6j)', short: 'PT • 6j' }
  ];

  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const JAM_OPS = Array.from({ length: 16 }, (_, i) => i + 6); // 06..21 (06:00 - 22:00)

  const PRESET_SHIFT = [
    { label: '06:00 - 14:00 (Pagi FT • 8 jam)', val: '06:00-14:00', jam: '8 jam', slot: 'Pagi' },
    { label: '14:00 - 22:00 (Sore FT • 8 jam)', val: '14:00-22:00', jam: '8 jam', slot: 'Sore' },
    { label: '09:00 - 15:00 (Pagi PT • 6 jam)', val: '09:00-15:00', jam: '6 jam', slot: 'Pagi' },
    { label: '15:00 - 21:00 (Sore PT • 6 jam)', val: '15:00-21:00', jam: '6 jam', slot: 'Sore' },
    { label: '17:00 - 22:00 (Sore PT • 5 jam)', val: '17:00-22:00', jam: '5 jam', slot: 'Sore' },
    { label: '12:00-15:00 & 17:00-22:00 (Split • 8 jam)', val: '12:00-15:00 & 17:00-22:00', jam: '8 jam', slot: 'Sore' },
    { label: 'FLEKSIBEL (06:00-14:00)', val: 'FLEKSIBEL', jam: '06:00-14:00', slot: 'Pagi' },
    { label: 'LIBUR', val: 'LIBUR', jam: '-', slot: 'Libur' }
  ];

  const WA_TUJUAN = '6289605987710';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const tanggalHariIni = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const formatTanggalPanjang = (d = new Date()) =>
    d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const infoPekan = () => {
    const now = new Date();
    const diff = now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1);
    const senin = new Date(now.getFullYear(), now.getMonth(), diff);
    const minggu = new Date(senin.getFullYear(), senin.getMonth(), senin.getDate() + 6);
    const daftarTanggal = HARI.map((namaHari, idx) => {
      const t = new Date(senin.getFullYear(), senin.getMonth(), senin.getDate() + idx);
      return `${namaHari} (${t.getDate()}/${t.getMonth() + 1})`;
    });
    const rentang = `${senin.getDate()}/${senin.getMonth() + 1} – ${minggu.getDate()}/${minggu.getMonth() + 1} ${minggu.getFullYear()}`;
    return { rentang, daftarTanggal };
  };

  const parseRentangJam = (shiftStr) => {
    if (!shiftStr || shiftStr === 'LIBUR') return [];
    const teks = shiftStr === 'FLEKSIBEL' ? '06:00-14:00' : shiftStr;
    const hasil = [];
    const regex = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/g;
    let m;
    while ((m = regex.exec(teks)) !== null) {
      const mulai = parseInt(m[1], 10) + parseInt(m[2], 10) / 60;
      const selesai = parseInt(m[3], 10) + parseInt(m[4], 10) / 60;
      if (selesai > mulai) hasil.push([mulai, selesai]);
    }
    return hasil;
  };

  const deteksiSlot = (shiftStr) => {
    if (!shiftStr || shiftStr === 'LIBUR') return 'Libur';
    if (shiftStr.includes('&')) return 'Sore'; // Split shift otomatis terhitung Sore
    const segmen = parseRentangJam(shiftStr);
    if (!segmen.length) return 'Pagi';
    return segmen[0][0] < 13 ? 'Pagi' : 'Sore';
  };

  const hitungDurasiTeks = (shiftStr) => {
    if (!shiftStr || shiftStr === 'LIBUR') return '';
    if (shiftStr === 'FLEKSIBEL') return '06:00–14:00';
    const segmen = parseRentangJam(shiftStr);
    if (!segmen.length) return '';
    const total = segmen.reduce((acc, [a, b]) => acc + (b - a), 0);
    return `${Number.isInteger(total) ? total : total.toFixed(1)} jam`;
  };

  const buatTeksRekapWA = (rentang, daftarTanggal, jadwal) => {
    const baris = [
      `☕ *JADWAL SHIFT KOPI 116 CONDONGCATUR*`,
      `🗓️ Periode: *${rentang}*`,
      `⏰ Operasional: 06:00 – 22:00`,
      ``
    ];
    HARI.forEach((hari, idx) => {
      baris.push(`📌 *${daftarTanggal[idx]}*`);
      STAF.forEach((s) => {
        const val = jadwal?.[s.nama]?.[hari] || 'FLEKSIBEL';
        const ikon = val === 'LIBUR' ? '🔴' : val === 'FLEKSIBEL' ? '🟢' : '☕';
        baris.push(`  ${ikon} ${s.nama}: ${val}`);
      });
      baris.push(``);
    });
    baris.push(`_Maks. 2 orang Pagi & 2 orang Sore (Split Shift terhitung Sore)._`);
    return baris.join('\n');
  };

  Portal.daftarModul({
    id: 'sdm-lengkap',
    nama: 'SDM & Kepegawaian',
    ket: 'Jadwal shift, absensi sesi 1/2, timeline & pengajuan.',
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
      // ===================================================================
      // 1. JADWAL KERJA (Grid Mingguan, Kunci Pekan, Timeline & Kepadatan)
      // ===================================================================
      jadwal: {
        judul: 'Jadwal kerja',
        ikon: 'cal',
        render(el, ctx) {
          const { rentang, daftarTanggal } = infoPekan();
          const jadwal = ctx.ambil('jadwal_mingguan_v2', {});
          const terkunci = ctx.ambil('jadwal_terkunci', false);
          const modeAdmin = ctx.ambil('jadwal_mode_admin', false);
          const hariAktifIdx = ctx.ambil('jadwal_hari_timeline', 0);
          const editTarget = ctx.ambil('jadwal_edit_target', null);

          const dapatEdit = !terkunci || modeAdmin;

          const hitungSlotHari = (hari) => {
            let pagi = 0;
            let sore = 0;
            STAF.forEach((s) => {
              const val = jadwal?.[s.nama]?.[hari] || 'FLEKSIBEL';
              const slot = deteksiSlot(val);
              if (slot === 'Pagi') pagi++;
              if (slot === 'Sore') sore++;
            });
            return { pagi, sore };
          };

          const hariDipilih = HARI[hariAktifIdx] || 'Senin';

          const kepadatanPerJam = JAM_OPS.map((jam) => {
            let jumlah = 0;
            STAF.forEach((s) => {
              const val = jadwal?.[s.nama]?.[hariDipilih] || 'FLEKSIBEL';
              const segmen = parseRentangJam(val);
              if (segmen.some(([a, b]) => jam >= a && jam < b)) jumlah++;
            });
            return { jam, jumlah };
          });

          el.innerHTML = `
            <div class="card" style="padding:16px;margin-bottom:14px;background:linear-gradient(135deg,#6e3b23,#4a2514);color:#fff;border:none">
              <div style="font-size:18px;font-weight:700;margin-bottom:4px">Jadwal Shift Mandiri – Kopi 116</div>
              <div style="font-size:12px;opacity:.88;margin-bottom:12px">
                Maks. 2 orang Pagi & 2 orang Sore (Split Shift otomatis terhitung Sore)
              </div>
              <div style="background:rgba(255,255,255,.12);padding:10px 12px;border-radius:12px">
                <div style="font-size:13px;font-weight:600;margin-bottom:6px">${esc(rentang)}</div>
                <span style="display:inline-block;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600;
                  background:${terkunci ? '#fef08a' : '#bbf7d0'};color:#1f2937">
                  ${terkunci ? (modeAdmin ? 'Mode Admin Aktif (Dapat Edit)' : 'Pekan Terkunci (Aktif untuk Kru)') : 'Pekan Terbuka (Kru Dapat Mengisi)'}
                </span>
              </div>
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px">
              <span class="chip ok">Tersinkron ke Google Sheets</span>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" id="btn-mode-admin" class="btn" style="background:#fef08a;color:#713f12;border:none">
                  ${modeAdmin ? 'Keluar Admin' : 'Mode Admin'}
                </button>
                <button type="button" id="btn-kunci-pekan" class="btn">
                  ${terkunci ? 'Buka Kunci' : 'Kunci Pekan'}
                </button>
                <button type="button" id="btn-kirim-wa" class="btn brand" style="background:#16a34a;border-color:#16a34a">
                  Kirim Rekap ke WA
                </button>
              </div>
            </div>

            ${editTarget ? `
              <div class="card" style="padding:14px;margin-bottom:14px;border:1px solid var(--brand,#8b5cf6)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                  <strong>Atur Shift: ${esc(editTarget.petugas)} — ${esc(editTarget.hari)}</strong>
                  <button type="button" id="btn-batal-edit" class="btn" style="padding:4px 10px">Tutup</button>
                </div>
                <select id="sel-preset-shift" style="width:100%;padding:10px;border-radius:10px;margin-bottom:8px">
                  ${PRESET_SHIFT.map((p) => `<option value="${esc(p.val)}">${esc(p.label)}</option>`).join('')}
                </select>
                <input id="inp-custom-shift" type="text" placeholder="Atau ketik jam custom, mis. 12:00-15:00 & 17:00-22:00"
                  style="width:100%;padding:10px;border-radius:10px;margin-bottom:10px" />
                <button type="button" id="btn-simpan-sel" class="btn brand lg" style="width:100%">
                  Simpan Shift & Masuk Antrean Sheets
                </button>
              </div>
            ` : ''}

            <div class="card" style="padding:0;overflow-x:auto;margin-bottom:16px">
              <table style="width:100%;border-collapse:collapse;min-width:640px;font-size:12px">
                <thead>
                  <tr style="background:rgba(120,120,120,.12);text-align:center">
                    <th style="padding:10px;text-align:left;min-width:110px;position:sticky;left:0;background:var(--bg,#18181b);z-index:1">Karyawan</th>
                    ${HARI.map((h, i) => {
                      const sl = hitungSlotHari(h);
                      return `
                        <th style="padding:8px 6px;min-width:86px;border-left:1px solid rgba(120,120,120,.18)">
                          <div style="font-weight:700;margin-bottom:4px">${esc(daftarTanggal[i])}</div>
                          <div style="font-size:10px;color:${sl.pagi >= 2 ? '#ef4444' : '#10b981'};font-weight:600">
                            Pagi: ${sl.pagi}/2 ${sl.pagi >= 2 ? 'PENUH' : ''}
                          </div>
                          <div style="font-size:10px;color:${sl.sore >= 2 ? '#ef4444' : '#10b981'};font-weight:600">
                            Sore: ${sl.sore}/2 ${sl.sore >= 2 ? 'PENUH' : ''}
                          </div>
                        </th>
                      `;
                    }).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${STAF.map((s) => `
                    <tr style="border-top:1px solid rgba(120,120,120,.18)">
                      <td style="padding:10px;position:sticky;left:0;background:var(--bg,#18181b);z-index:1">
                        <div style="font-weight:700;font-size:13px">${esc(s.nama)}</div>
                        <span style="display:inline-block;margin-top:3px;padding:2px 7px;border-radius:6px;font-size:10px;
                          background:${s.peran.includes('Full') ? 'rgba(59,130,246,.16)' : 'rgba(234,179,8,.18)'};
                          color:${s.peran.includes('Full') ? '#60a5fa' : '#facc15'}">
                          ${esc(s.peran)}
                        </span>
                      </td>
                      ${HARI.map((h) => {
                        const val = jadwal?.[s.nama]?.[h] || 'FLEKSIBEL';
                        const isLibur = val === 'LIBUR';
                        const isFleks = val === 'FLEKSIBEL';
                        const isSplit = val.includes('&');
                        const durasi = hitungDurasiTeks(val);
                        const bg = isLibur
                          ? 'background:rgba(239,68,68,.15);border:1px solid rgba(239,68,68,.45);color:#f87171'
                          : isFleks
                            ? 'background:rgba(34,197,94,.15);border:1px solid rgba(34,197,94,.45);color:#4ade80'
                            : 'background:rgba(120,120,120,.08);border:1px solid rgba(120,120,120,.25)';
                        return `
                          <td style="padding:6px;border-left:1px solid rgba(120,120,120,.18);text-align:center">
                            <button type="button" data-edit-staf="${esc(s.nama)}" data-edit-hari="${esc(h)}"
                              style="width:100%;padding:8px 4px;border-radius:10px;cursor:pointer;font-size:11px;line-height:1.35;${bg}">
                              <div style="font-weight:700">${esc(val.replace(' & ', '\n'))}</div>
                              ${durasi ? `<div style="font-size:10px;opacity:.8;margin-top:2px">${esc(durasi)}</div>` : ''}
                              ${isSplit ? `<div style="font-size:9px;color:#60a5fa;font-weight:700;margin-top:2px">Slot Sore</div>` : ''}
                            </button>
                          </td>
                        `;
                      }).join('')}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div class="card" style="padding:16px">
              <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:10px;margin-bottom:12px">
                ${HARI.map((h, i) => `
                  <button type="button" data-tab-hari="${i}" class="btn"
                    style="white-space:nowrap;border-radius:999px;padding:6px 14px;font-size:12px;
                    ${i === hariAktifIdx ? 'background:#6e3b23;color:#fff;border-color:#6e3b23' : ''}">
                    ${esc(daftarTanggal[i])}
                  </button>
                `).join('')}
              </div>

              <div style="display:flex;justify-content:space-between;font-size:11px;opacity:.75;margin-bottom:8px;padding-left:68px">
                <span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span>
              </div>

              <div style="margin-bottom:14px">
                <div style="font-weight:700;font-size:13px;margin-bottom:8px">Timeline (${esc(hariDipilih)})</div>
                ${STAF.map((s) => {
                  const val = jadwal?.[s.nama]?.[hariDipilih] || 'FLEKSIBEL';
                  const segmen = parseRentangJam(val);
                  return `
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
                      <div style="width:60px;flex-shrink:0">
                        <div style="font-weight:700;font-size:12px">${esc(s.nama)}</div>
                        <div style="font-size:10px;opacity:.7">${esc(s.short)}</div>
                      </div>
                      <div style="flex:1;height:26px;border-radius:8px;position:relative;overflow:hidden;
                        background:${val === 'LIBUR' ? 'rgba(239,68,68,.16)' : 'rgba(120,120,120,.14)'}">
                        ${val === 'LIBUR'
                          ? '<span style="font-size:10px;color:#f87171;padding:0 8px;line-height:26px;font-weight:600">LIBUR</span>'
                          : segmen.map(([a, b]) => {
                              const left = ((a - 6) / 16) * 100;
                              const width = ((b - a) / 16) * 100;
                              return `
                                <div style="position:absolute;top:2px;bottom:2px;left:${left}%;width:${width}%;
                                  background:${val === 'FLEKSIBEL' ? '#15803d' : '#9a3412'};color:#fff;border-radius:6px;
                                  font-size:10px;font-weight:600;padding:0 6px;line-height:22px;white-space:nowrap;overflow:hidden">
                                  ${esc(val)}
                                </div>
                              `;
                            }).join('')
                        }
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>

              <div style="font-size:11px;font-weight:700;margin-bottom:6px">KEPADATAN STAF PER JAM (06:00 – 22:00):</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11px;margin-bottom:8px;opacity:.85">
                <span>🔴 0 org (Kosong)</span>
                <span>🟢 1–2 org (Ideal)</span>
                <span>🟡 3+ org (Ramai/Transisi)</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:4px">
                ${kepadatanPerJam.map(({ jam, jumlah }) => {
                  const warna = jumlah === 0
                    ? 'background:rgba(239,68,68,.2);color:#f87171;border:1px solid rgba(239,68,68,.4)'
                    : jumlah <= 2
                      ? 'background:#14532d;color:#bbf7d0'
                      : 'background:#854d0e;color:#fef08a';
                  return `
                    <div style="padding:6px 2px;border-radius:8px;text-align:center;font-size:11px;${warna}">
                      <div style="font-weight:700">${String(jam).padStart(2, '0')}</div>
                      <div>${jumlah}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `;

          el.querySelector('#btn-mode-admin').onclick = () => {
            ctx.simpan('jadwal_mode_admin', !modeAdmin);
            this.render(el, ctx);
          };

          el.querySelector('#btn-kunci-pekan').onclick = () => {
            ctx.simpan('jadwal_terkunci', !terkunci);
            ctx.toast(!terkunci ? 'Pekan dikunci untuk kru' : 'Kunci pekan dibuka');
            this.render(el, ctx);
          };

          el.querySelector('#btn-kirim-wa').onclick = () => {
            const teks = buatTeksRekapWA(rentang, daftarTanggal, ctx.ambil('jadwal_mingguan_v2', {}));
            window.open(`https://wa.me/${WA_TUJUAN}?text=${encodeURIComponent(teks)}`, '_blank');
          };

          el.querySelectorAll('[data-tab-hari]').forEach((btn) => {
            btn.onclick = () => {
              ctx.simpan('jadwal_hari_timeline', Number(btn.dataset.tabHari));
              this.render(el, ctx);
            };
          });

          el.querySelectorAll('[data-edit-staf]').forEach((btn) => {
            btn.onclick = () => {
              if (!dapatEdit) {
                ctx.toast('Pekan terkunci. Aktifkan Mode Admin untuk mengubah jadwal.');
                return;
              }
              ctx.simpan('jadwal_edit_target', {
                petugas: btn.dataset.editStaf,
                hari: btn.dataset.editHari
              });
              this.render(el, ctx);
            };
          });

          const btnBatal = el.querySelector('#btn-batal-edit');
          if (btnBatal) {
            btnBatal.onclick = () => {
              ctx.simpan('jadwal_edit_target', null);
              this.render(el, ctx);
            };
          }

          const btnSimpanSel = el.querySelector('#btn-simpan-sel');
          if (btnSimpanSel && editTarget) {
            btnSimpanSel.onclick = () => {
              const custom = el.querySelector('#inp-custom-shift').value.trim();
              const shiftBaru = custom || el.querySelector('#sel-preset-shift').value;

              const dataBaru = JSON.parse(JSON.stringify(ctx.ambil('jadwal_mingguan_v2', {})));
              if (!dataBaru[editTarget.petugas]) dataBaru[editTarget.petugas] = {};
              dataBaru[editTarget.petugas][editTarget.hari] = shiftBaru;

              ctx.simpan('jadwal_mingguan_v2', dataBaru);
              ctx.simpan('jadwal_edit_target', null);

              const idBaris = `jdw-${Date.now()}`;
              ctx.antrean.tambah(idBaris, {
                id: idBaris,
                tipe: 'jadwal',
                minggu: rentang,
                petugas: editTarget.petugas,
                hari: editTarget.hari,
                shift: shiftBaru
              });

              ctx.toast(`Jadwal ${editTarget.petugas} (${editTarget.hari}) tersimpan`);
              this.render(el, ctx);
            };
          }
        }
      },

      // ===================================================================
      // 2. ABSENSI (Sesi 1 Utama & Sesi 2 Split Shift Tanpa Blokir GPS)
      // ===================================================================
      absensi: {
        judul: 'Absensi',
        ikon: 'check',
        render(el, ctx) {
          const log = ctx.ambil('log_absen', []);
          const petugasAktif = ctx.ambil('absen_petugas_terpilih', '');

          el.innerHTML = `
            <div class="card" style="padding:18px;margin-bottom:16px">
              <div style="text-align:center;margin-bottom:14px">
                <div style="font-size:11px;letter-spacing:.08em;font-weight:700;color:#b45309">116 BREW CONDONGCATUR</div>
                <h1 class="h1" style="margin:4px 0 8px">Absensi Karyawan</h1>
                <div id="absen-jam-live" style="display:inline-block;padding:6px 14px;border-radius:999px;
                  background:rgba(120,120,120,.14);font-size:12px;font-weight:600">
                  ${esc(formatTanggalPanjang())} • ${new Date().toLocaleTimeString('id-ID')}
                </div>
              </div>

              <label style="display:block;font-weight:700;font-size:13px;margin-bottom:6px">Pilih Nama Karyawan</label>
              <select id="sdm-petugas" style="width:100%;padding:12px;border-radius:12px;margin-bottom:10px;font-size:14px">
                <option value="">-- Pilih Nama Anda --</option>
                ${STAF.map((s) => `<option value="${esc(s.nama)}" ${petugasAktif === s.nama ? 'selected' : ''}>${esc(s.nama)} — ${esc(s.peran)}</option>`).join('')}
              </select>

              <div style="padding:10px 12px;border-radius:10px;background:rgba(120,120,120,.12);font-size:12px;margin-bottom:16px">
                📍 GPS tidak aktif (Absensi tetap dapat dilakukan).
              </div>

              <div class="gh" style="margin-top:0">SHIFT UTAMA / SESI 1</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
                <button type="button" class="btn lg" data-aksi="Jam Masuk 1"
                  style="background:#15803d;color:#fff;border:none;font-weight:700">Jam Masuk 1</button>
                <button type="button" class="btn lg" data-aksi="Jam Keluar 1"
                  style="background:#b91c1c;color:#fff;border:none;font-weight:700">Jam Keluar 1</button>
              </div>

              <div class="gh">SHIFT LANJUTAN / SPLIT (SESI 2)</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                <button type="button" class="btn lg" data-aksi="Jam Masuk 2"
                  style="background:#0369a1;color:#fff;border:none;font-weight:700">Jam Masuk 2</button>
                <button type="button" class="btn lg" data-aksi="Jam Keluar 2"
                  style="background:#b45309;color:#fff;border:none;font-weight:700">Jam Keluar 2</button>
              </div>
            </div>

            <div class="gh">Riwayat Absensi Tercatat (${log.length})</div>
            <div class="list">
              ${log.length === 0
                ? '<div class="li"><span class="muted">Belum ada catatan absensi.</span></div>'
                : log.slice().reverse().map((item) => `
                    <div class="li">
                      <div>
                        <strong>${esc(item.petugas)}</strong>
                        <div class="tiny muted">${esc(item.tanggal)} • ${esc(item.waktu)}</div>
                      </div>
                      <span class="chip ${item.jenis.includes('Masuk') ? 'ok' : 'warn'}">${esc(item.jenis)}</span>
                    </div>
                  `).join('')
              }
            </div>
          `;

          const timer = setInterval(() => {
            const box = el.querySelector('#absen-jam-live');
            if (!box) {
              clearInterval(timer);
              return;
            }
            box.textContent = `${formatTanggalPanjang()} • ${new Date().toLocaleTimeString('id-ID')}`;
          }, 1000);

          const selPetugas = el.querySelector('#sdm-petugas');
          selPetugas.onchange = () => ctx.simpan('absen_petugas_terpilih', selPetugas.value);

          el.querySelectorAll('button[data-aksi]').forEach((btn) => {
            btn.onclick = () => {
              const petugas = selPetugas.value;
              if (!petugas) {
                ctx.toast('Pilih nama karyawan terlebih dahulu.');
                return;
              }
              const jenis = btn.dataset.aksi;
              const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
              const idBaris = `abs-${Date.now()}`;
              const entri = {
                id: idBaris,
                tipe: 'absensi',
                petugas,
                jenis,
                waktu,
                tanggal: tanggalHariIni()
              };

              ctx.simpan('log_absen', [...ctx.ambil('log_absen', []), entri]);
              ctx.antrean.tambah(idBaris, entri);
              ctx.toast(`${petugas}: ${jenis} (${waktu}) tersimpan`);
              this.render(el, ctx);
            };
          });
        }
      },

      // ===================================================================
      // 3. PENGAJUAN (Jadwal Libur & Ajukan Izin)
      // ===================================================================
      pengajuan: {
        judul: 'Pengajuan',
        ikon: 'doc',
        render(el, ctx) {
          const riwayatIzin = ctx.ambil('log_izin_sdm', []);

          el.innerHTML = `
            <div class="card" style="padding:18px;margin-bottom:16px">
              <h1 class="h1" style="margin-bottom:4px">Keterangan Tidak Masuk</h1>
              <p class="lead">Ajukan jadwal libur mingguan atau izin sakit / urusan keluar.</p>

              <label style="display:block;font-weight:700;font-size:13px;margin:12px 0 6px">Pilih Nama Karyawan</label>
              <select id="izin-petugas" style="width:100%;padding:12px;border-radius:12px;margin-bottom:12px">
                <option value="">-- Pilih Nama Anda --</option>
                ${STAF.map((s) => `<option value="${esc(s.nama)}">${esc(s.nama)} — ${esc(s.peran)}</option>`).join('')}
              </select>

              <label style="display:block;font-weight:700;font-size:13px;margin-bottom:6px">Keterangan Tidak Masuk</label>
              <input id="izin-alasan" type="text" placeholder="Alasan izin (opsional, misal: Sakit / Urusan keluar)"
                style="width:100%;padding:12px;border-radius:12px;margin-bottom:14px" />

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                <button type="button" id="btn-jadwal-libur" class="btn lg"
                  style="background:#be123c;color:#fff;border:none;font-weight:700">Jadwal Libur</button>
                <button type="button" id="btn-ajukan-izin" class="btn lg"
                  style="background:#d97706;color:#fff;border:none;font-weight:700">Ajukan Izin</button>
              </div>
            </div>

            <div class="gh">Riwayat Pengajuan (${riwayatIzin.length})</div>
            <div class="list">
              ${riwayatIzin.length === 0
                ? '<div class="li"><span class="muted">Belum ada pengajuan libur atau izin.</span></div>'
                : riwayatIzin.slice().reverse().map((r) => `
                    <div class="li">
                      <div>
                        <strong>${esc(r.petugas)} — ${esc(r.kategori)}</strong>
                        <div class="tiny muted">${esc(r.tanggal)} • ${esc(r.alasan || 'Tanpa keterangan tambahan')}</div>
                      </div>
                      <span class="chip ${r.kategori === 'Jadwal Libur' ? 'warn' : 'ok'}">${esc(r.kategori)}</span>
                    </div>
                  `).join('')
              }
            </div>
          `;

          const kirimPengajuan = (kategori) => {
            const petugas = el.querySelector('#izin-petugas').value;
            if (!petugas) {
              ctx.toast('Pilih nama karyawan terlebih dahulu.');
              return;
            }
            const alasan = el.querySelector('#izin-alasan').value.trim();
            const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            const tanggal = tanggalHariIni();
            const idBaris = `izn-${Date.now()}`;

            const jenisLengkap = alasan ? `${kategori} (${alasan})` : kategori;
            ctx.simpan('log_izin_sdm', [...riwayatIzin, { id: idBaris, petugas, kategori, alasan, tanggal }]);
            ctx.antrean.tambah(idBaris, {
              id: idBaris,
              tipe: 'absensi',
              petugas,
              jenis: jenisLengkap,
              waktu,
              tanggal
            });

            ctx.toast(`${kategori} atas nama ${petugas} masuk antrean kirim`);
            this.render(el, ctx);
          };

          el.querySelector('#btn-jadwal-libur').onclick = () => kirimPengajuan('Jadwal Libur');
          el.querySelector('#btn-ajukan-izin').onclick = () => kirimPengajuan('Izin');
        }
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
