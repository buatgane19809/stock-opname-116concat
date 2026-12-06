import IndukUmum, { type Kolom } from './IndukUmum'

const KOLOM: Kolom[] = [
  { f: 'nama', label: 'Nama petugas', wajib: true, ph: 'Contoh: ANDI' },
  { f: 'pin', label: 'PIN (4–8 angka)', tipe: 'pin', ph: 'Contoh: 1234' },
]

export default function Petugas() {
  return (
    <IndukUmum
      jenis="petugas"
      judul="Petugas"
      lead="Orang yang boleh masuk ke aplikasi. PIN disimpan teracak (hash), jadi tidak bisa dibaca siapa pun, termasuk dari Sheet."
      namaSatu="petugas"
      ikon="user"
      warnaIkon="#AF52DE"
      kolom={KOLOM}
      tampil={(r) => ({
        judul: String(r.nama),
        sub: r.adaPin === false ? 'Belum punya PIN' : 'PIN tersimpan aman',
      })}
      catatanForm="Lupa PIN? Ubah petugasnya lalu isi PIN baru. Petugas nonaktif tidak bisa masuk."
    />
  )
}
