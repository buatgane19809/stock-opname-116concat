import IndukUmum, { type Kolom } from './IndukUmum'

const KOLOM: Kolom[] = [
  { f: 'nama', label: 'Nama pemasok', wajib: true, ph: 'Contoh: CV Sumber Susu' },
  { f: 'wa', label: 'No. WhatsApp', tipe: 'wa', ph: '08xxxxxxxxxx' },
  { f: 'ket', label: 'Keterangan', ph: 'Contoh: kirim tiap Senin' },
]

export default function Pemasok() {
  return (
    <IndukUmum
      jenis="pemasok"
      judul="Pemasok"
      lead="Toko atau orang yang mengirim barang. Nomor WhatsApp dipakai untuk mengirim Surat Permintaan."
      namaSatu="pemasok"
      ikon="truck"
      warnaIkon="#FF9500"
      kolom={KOLOM}
      tampil={(r) => ({ judul: String(r.nama), sub: [r.wa ? `WA ${r.wa}` : 'Tanpa WA', r.ket].filter(Boolean).join(' · ') })}
      catatanForm="Nomor yang diawali 0 otomatis diubah jadi 62 supaya bisa dibuka di WhatsApp."
    />
  )
}
