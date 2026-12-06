export interface Item {
  sku: string
  nama: string
  satuan: string
  stok: number | null
  kategori?: string
  min?: number | null
  /** Satuan lain, mis. { satuan: 'botol', isi: 2000 } artinya 1 botol = 2000 satuan dasar (gr). */
  konversi?: Konversi[]
  baru?: boolean // barang tidak ada di master (diinput manual)
}

export interface Konversi {
  satuan: string
  isi: number
}

/** Jumlah yang diketik dalam satuan lain (qty utama tetap disimpan dalam satuan dasar). */
export interface UnitQty {
  satuan: string
  isi: number
  qty: number
}

export interface Restock {
  sku: string
  nama: string
  satuan: string
  kategori: string
  min: number | null
  stok: number | null // perkiraan stok sekarang
  pakaiPerHari: number | null
  habisDalam: number | null // hari
  pesanDalam: number | null // hari lagi harus pesan (<=0 = sekarang)
  tanggalPesan: string | null // YYYY-MM-DD
  saranQty: number
  status: 'SEKARANG' | 'SEGERA' | 'AMAN' | 'KURANG_DATA'
  dasar: string // penjelasan singkat cara hitung
}

export interface RestockData {
  items: Restock[]
  leadTime: number
  hariStok: number
  fetchedAt: string
}

export interface Supplier {
  nama: string
  wa: string
  ket: string
}

export interface MasterData {
  items: Item[]
  petugas: string[]
  supplier: Supplier[]
  pengaturan: Record<string, string>
  syncedAt: string
}

export interface Session {
  token: string
  nama: string
}

export interface SoEntry {
  id: string
  timestamp: string // "YYYY-MM-DD HH:mm:ss" jam HP
  petugas: string
  sku: string
  nama: string
  satuan: string
  qty: number
  lokasi: string
  stokSistem: number | null
  catatan: string
  rincian?: string // mis. "2 botol + 350 gr"
  terkirim?: boolean
}

export type Jenis = 'MASUK' | 'KELUAR' | 'ORDER'

export interface DocItem {
  sku: string
  nama: string
  satuan: string
  qty: number
  catatan: string
  stok?: number | null
  unit?: UnitQty
  qtyPesan?: number // jumlah di Surat Permintaan (khusus Terima Barang)
}

export interface Doc {
  id: string
  jenis: Jenis
  noDok: string
  tanggal: string // YYYY-MM-DD
  timestamp: string
  petugas: string
  pihak: string
  pihakWa?: string
  refNo?: string // No. Surat Permintaan yang jadi acuan penerimaan
  keterangan: string
  items: DocItem[]
  terkirim?: boolean
}

export interface Draft {
  tanggal: string
  pihak: string
  pihakWa?: string
  refNo?: string
  keterangan: string
  items: DocItem[]
}

export const JENIS_INFO: Record<
  Jenis,
  { label: string; dok: string; prefix: string; pihak: string; pihakHint: string; warna: string }
> = {
  MASUK: {
    label: 'Terima Barang',
    dok: 'Bukti Penerimaan Barang',
    prefix: 'BM',
    pihak: 'Diterima dari',
    pihakHint: 'Contoh: nama supplier / gudang',
    warna: 'emerald',
  },
  KELUAR: {
    label: 'Barang Keluar',
    dok: 'Surat Jalan',
    prefix: 'SJ',
    pihak: 'Dikirim ke',
    pihakHint: 'Contoh: Outlet Condongcatur',
    warna: 'rose',
  },
  ORDER: {
    label: 'Permintaan Barang',
    dok: 'Surat Permintaan Barang',
    prefix: 'SP',
    pihak: 'Supplier / tujuan',
    pihakHint: 'Pilih atau ketik nama supplier',
    warna: 'amber',
  },
}
