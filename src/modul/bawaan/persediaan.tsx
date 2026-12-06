// Modul bawaan: Persediaan (stock opname, terima, keluar, permintaan, dokumen, data induk).
// Didaftarkan lewat daftarModul() seperti modul lain. Halaman dimuat malas (code splitting).
import { lazy } from 'react'
import { store } from '../../lib/store'
import { daftarKirim } from '../antrean'
import { daftarModul, type TampilanProps } from '../registri'
import { kirimInduk } from '../../lib/induk'

const Ringkasan = lazy(() => import('../../pages/Dashboard'))
const Opname = lazy(() => import('../../pages/Opname'))
const Transaksi = lazy(() => import('../../pages/Transaksi'))
const Dokumen = lazy(() => import('../../pages/Dokumen'))
const Koreksi = lazy(() => import('../../pages/Koreksi'))
const Pengaturan = lazy(() => import('../../pages/Pengaturan'))
const Barang = lazy(() => import('../../pages/induk/Barang'))
const Petugas = lazy(() => import('../../pages/induk/Petugas'))
const Pemasok = lazy(() => import('../../pages/induk/Pemasok'))
const Database = lazy(() => import('../../pages/induk/Database'))

const Terima = () => <Transaksi jenis="MASUK" />
const Keluar = () => <Transaksi jenis="KELUAR" />
const Minta = () => <Transaksi jenis="ORDER" />
const HalRingkasan = ({ ke }: TampilanProps) => <Ringkasan go={(t) => ke(t === 'ORDER' ? 'minta' : t === 'SO' ? 'opname' : 'koreksi')} />
const HalKoreksi = ({ ke }: TampilanProps) => <Koreksi onBack={() => ke('dok')} />
const HalPengaturan = ({ ke }: TampilanProps) => <Pengaturan onBack={() => ke('dash')} />

// Angka di kartu portal: barang yang perlu dipesan (dari data ringkasan terakhir di HP).
let angkaPerluPesan: number | null = null
const segarkanAngka = () =>
  void store.getDashboard(30).then((d) => {
    angkaPerluPesan = d ? d.kpi.perluRestock + d.kpi.segera : null
  })

export function daftarPersediaan() {
  segarkanAngka()
  // Perubahan Data Induk ikut terkirim lewat tombol "Kirim hasil".
  daftarKirim('persediaan', (items) => kirimInduk(items))
  daftarModul({
    id: 'persediaan',
    nama: 'Persediaan',
    ket: 'Stock opname, terima barang, permintaan, dan dokumen gudang.',
    status: 'Aktif',
    label: 'Modul inti',
    mesh: 'g-brand',
    ikon: 'box',
    urutan: 10,
    beranda: 'dash',
    angka: () => (angkaPerluPesan === null ? ['Siap', 'ketuk untuk membuka'] : [angkaPerluPesan, 'barang perlu dipesan']),
    tampilan: {
      dash: { judul: 'Ringkasan', ikon: 'chart', komponen: HalRingkasan },
      opname: { judul: 'Stock Opname', ikon: 'clip', komponen: Opname },
      terima: { judul: 'Terima Barang', ikon: 'in', komponen: Terima },
      keluar: { judul: 'Barang Keluar', ikon: 'out', komponen: Keluar },
      minta: { judul: 'Permintaan', ikon: 'cart', komponen: Minta },
      dok: { judul: 'Dokumen', ikon: 'doc', komponen: Dokumen },
      koreksi: { judul: 'Koreksi Data', ikon: 'trash', komponen: HalKoreksi },
      barang: { judul: 'Daftar Barang', ikon: 'box', komponen: Barang },
      petugas: { judul: 'Petugas', ikon: 'people', komponen: Petugas },
      pemasok: { judul: 'Pemasok', ikon: 'truck', komponen: Pemasok },
      database: { judul: 'Database & Migrasi', ikon: 'db', komponen: Database },
      set: { judul: 'Pengaturan', ikon: 'gear', komponen: HalPengaturan },
    },
    nav: [
      [
        'Persediaan',
        [
          ['dash', 'Ringkasan', 'chart'],
          ['opname', 'Stock Opname', 'clip'],
          ['terima', 'Terima Barang', 'in'],
          ['keluar', 'Barang Keluar', 'out'],
          ['minta', 'Permintaan', 'cart'],
          ['dok', 'Dokumen', 'doc', 'q'],
        ],
      ],
      [
        'Data Induk',
        [
          ['barang', 'Daftar Barang', 'box'],
          ['petugas', 'Petugas', 'people'],
          ['pemasok', 'Pemasok', 'truck'],
          ['database', 'Database & Migrasi', 'db'],
        ],
      ],
      [
        'Lainnya',
        [
          ['koreksi', 'Koreksi Data', 'trash'],
          ['set', 'Pengaturan', 'gear'],
        ],
      ],
    ],
    tab: [['dash', 'Ringkasan', 'chart'], ['opname', 'Opname', 'clip'], ['tambah'], ['dok', 'Dokumen', 'doc'], ['menu', 'Menu', 'dots']],
    aksi: [
      ['opname', 'Pindai barang', 'scan', '#FF2D55'],
      ['opname', 'Hitung opname', 'clip', '#0A84FF'],
      ['terima', 'Terima barang', 'in', '#34C759'],
      ['keluar', 'Barang keluar', 'out', '#FF9500'],
      ['minta', 'Buat permintaan', 'cart', '#AF52DE'],
      ['barang', 'Tambah barang', 'plus', '#5856D6'],
    ],
    saatBuka: () => segarkanAngka(),
    saatTutup: () => segarkanAngka(),
  })
}
