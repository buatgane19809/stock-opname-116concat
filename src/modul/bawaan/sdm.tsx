// Modul bawaan: SDM & Kepegawaian (hanya KERANGKA). Halaman jadwal kerja/absen/pengajuan
// sengaja tidak dibuat: itu bagian komunitas. Lihat docs/PANDUAN-MODUL.md.
import { Ikon } from '../ikon'
import { daftarModul } from '../registri'

function KerangkaSdm() {
  const slot: [string, string, string][] = [
    ['cal', 'Jadwal kerja', 'Atur jadwal kerja mingguan per petugas.'],
    ['check', 'Absensi', 'Catat jam masuk & pulang dari HP.'],
    ['file', 'Pengajuan', 'Izin, cuti, dan lembur dengan persetujuan.'],
  ]
  return (
    <>
      <div className="row-h">
        <h1 className="h1">SDM &amp; Kepegawaian</h1>
        <span className="badge">Kerangka</span>
      </div>
      <p className="lead">Tempat sudah disiapkan. Halamannya dikembangkan oleh komunitas lewat modul tambahan.</p>
      <div className="mesh g-violet bigmesh">
        <span className="lbl">Status modul</span>
        <div className="n">0</div>
        <small>halaman dibuat · kerangka siap</small>
      </div>
      <div className="gh">YANG BISA DIBUAT KOMUNITAS</div>
      <div className="list">
        {slot.map(([ikon, judul, ket]) => (
          <div key={judul} className="li">
            <span className="ic" style={{ background: '#AF52DE' }}>
              <Ikon n={ikon} />
            </span>
            <span className="tx">
              <b>{judul}</b>
              <small>{ket}</small>
            </span>
            <span className="chip">Kosong</span>
          </div>
        ))}
      </div>
      <p className="gf">
        Mau membuat modul ini? Ikuti panduan pembuat modul (docs/PANDUAN-MODUL.md). Modul memakai tab Sheet sendiri berawalan nama modul, jadi tidak
        mengganggu data Persediaan.
      </p>
    </>
  )
}

export function daftarSdm() {
  daftarModul({
    id: 'sdm',
    nama: 'SDM & Kepegawaian',
    ket: 'Jadwal kerja, absen, pengajuan. Kerangka siap, halaman dikembangkan komunitas.',
    status: 'Kerangka',
    label: 'Dikembangkan komunitas',
    mesh: 'g-violet',
    ikon: 'people',
    urutan: 20,
    beranda: 'kerangka',
    angka: [0, 'halaman dibuat · kerangka siap'],
    tombolKirim: false,
    tampilan: { kerangka: { judul: 'SDM & Kepegawaian', ikon: 'people', komponen: KerangkaSdm } },
    nav: [
      [
        'SDM & Kepegawaian',
        [
          ['kerangka', 'Tentang kerangka', 'people'],
          ['jadwal', 'Jadwal kerja', 'cal', 'slot'],
          ['absen', 'Absensi', 'check', 'slot'],
          ['ajuan', 'Pengajuan', 'file', 'slot'],
        ],
      ],
    ],
    tab: [['kerangka', 'Kerangka', 'people'], ['portal', 'Portal', 'grid']],
  })
}
