import { bisaDicari, cariBarcode } from '../../lib/barcode'
import { pergi } from '../../lib/rute'
import { Ikon } from '../../modul/ikon'
import IndukUmum, { type Kolom } from './IndukUmum'

const angka = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('id-ID') : '–')

const KOLOM: Kolom[] = [
  { f: 'sku', label: 'Kode barang (SKU)', wajib: true, ph: 'Contoh: S01 atau kode barcode' },
  { f: 'nama', label: 'Nama barang', wajib: true, ph: 'Contoh: Susu UHT' },
  { f: 'satuan', label: 'Satuan terkecil', wajib: true, ph: 'gr / ml / pcs' },
  { f: 'kategori', label: 'Kategori', ph: 'Contoh: SUSU' },
  { f: 'stokAwal', label: 'Stok awal', tipe: 'angka', ph: '0', bagian: 'Stok' },
  { f: 'min', label: 'Batas minimum', tipe: 'angka', ph: 'Kalau di bawah ini = perlu pesan', bagian: 'Stok' },
  { f: 'hargaBeli', label: 'Harga beli / satuan', tipe: 'angka', ph: 'Rupiah per satuan terkecil', bagian: 'Stok' },
  { f: 'satuan2', label: 'Satuan besar 1', ph: 'Contoh: kotak', bagian: 'Satuan besar (opsional)' },
  { f: 'isi2', label: 'Isi satuan besar 1', tipe: 'angka', ph: 'Contoh: 1000', bagian: 'Satuan besar (opsional)' },
  { f: 'satuan3', label: 'Satuan besar 2', ph: 'Contoh: karton', bagian: 'Satuan besar (opsional)' },
  { f: 'isi3', label: 'Isi satuan besar 2', tipe: 'angka', ph: 'Contoh: 12000', bagian: 'Satuan besar (opsional)' },
]

export default function Barang() {
  return (
    <IndukUmum
      jenis="barang"
      judul="Daftar Barang"
      lead="Tambah, ubah, atau nonaktifkan barang. Stok sistem dihitung otomatis dari stok awal + barang masuk − barang keluar."
      namaSatu="barang"
      ikon="box"
      kolom={KOLOM}
      tampil={(r) => ({
        judul: String(r.nama || r.sku),
        sub: [r.sku, r.kategori, r.satuan].filter(Boolean).join(' · '),
        kanan: `Stok ${angka(r.stok)} ${r.satuan ?? ''}`,
      })}
      isiDariKunci={{
        label: 'Isi nama otomatis dari barcode',
        bisa: bisaDicari,
        cari: async (k) => {
          const h = await cariBarcode(k)
          return h ? { nama: h.nama, satuan: h.satuan } : null
        },
      }}
      catatanForm={<>Contoh satuan besar: <b>kotak</b> isi <b>1000</b> artinya 1 kotak = 1000 ml. Harga beli dipakai untuk menghitung nilai stok.</>}
      tombolTambahan={
        <button
          className="btn"
          onClick={() => {
            sessionStorage.setItem('imporJenis', 'barang')
            pergi('persediaan', 'database')
          }}
        >
          <Ikon n="upload" size={16} /> Impor dari file
        </button>
      }
    />
  )
}
