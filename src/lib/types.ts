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
  tujuan?: Tujuan // khusus Barang Keluar
  keterangan: string
  items: DocItem[]
  terkirim?: boolean
}

export interface Draft {
  tanggal: string
  pihak: string
  pihakWa?: string
  refNo?: string
  tujuan?: Tujuan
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
    pihakHint: 'Contoh: nama pemasok / gudang',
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
    pihak: 'Pemasok / tujuan',
    pihakHint: 'Pilih atau ketik nama pemasok',
    warna: 'amber',
  },
}

export type Tujuan = 'DIJUAL' | 'DIPAKAI' | 'RETUR' | 'RUSAK' | 'TRANSFER' | 'LAINNYA'

/** Tujuan barang keluar: menentukan judul dokumen, label pihak, dan kolom tanda tangan. */
export const TUJUAN_INFO: Record<Tujuan, { label: string; singkat: string; dok: string; prefix: string; pihak: string; pihakHint: string; ttd: string[] }> = {
  DIJUAL: { label: 'Dijual ke pembeli', singkat: 'Dijual', dok: 'Nota Penjualan Barang', prefix: 'NJ', pihak: 'Pembeli', pihakHint: 'Nama pembeli / toko', ttd: ['Penjual', 'Pembeli'] },
  DIPAKAI: { label: 'Dipakai outlet / bar', singkat: 'Dipakai', dok: 'Bukti Pemakaian Barang', prefix: 'BP', pihak: 'Dipakai di', pihakHint: 'Contoh: Bar / Dapur', ttd: ['Diserahkan', 'Diterima (bar/dapur)', 'Mengetahui'] },
  RETUR: { label: 'Retur ke pemasok', singkat: 'Retur', dok: 'Surat Retur Barang', prefix: 'RT', pihak: 'Pemasok', pihakHint: 'Pilih atau ketik nama pemasok', ttd: ['Pengirim', 'Pemasok', 'Mengetahui'] },
  RUSAK: { label: 'Rusak / expired / dibuang', singkat: 'Rusak', dok: 'Berita Acara Barang Rusak', prefix: 'BR', pihak: 'Penyebab / lokasi', pihakHint: 'Contoh: expired, tumpah, jatuh', ttd: ['Petugas', 'Saksi', 'Mengetahui'] },
  TRANSFER: { label: 'Transfer ke outlet lain', singkat: 'Transfer', dok: 'Surat Jalan', prefix: 'SJ', pihak: 'Dikirim ke', pihakHint: 'Contoh: Outlet Condongcatur', ttd: ['Pengirim', 'Pengemudi / Kurir', 'Penerima'] },
  LAINNYA: { label: 'Lainnya', singkat: 'Lainnya', dok: 'Bukti Barang Keluar', prefix: 'BK', pihak: 'Tujuan', pihakHint: 'Tulis tujuannya', ttd: ['Pengirim', 'Penerima', 'Mengetahui'] },
}

/** Judul dokumen sesuai jenis & tujuan. */
export function docTitle(d: Pick<Doc, 'jenis' | 'tujuan'>): string {
  if (d.jenis === 'KELUAR') return TUJUAN_INFO[d.tujuan ?? 'TRANSFER'].dok
  return JENIS_INFO[d.jenis].dok
}

// ---------------- Dashboard ----------------
export type Level = 'kritis' | 'perhatian' | 'info' | 'bagus'
export interface DashItem {
  sku: string
  nama: string
  satuan: string
  kategori: string
  stokSistem: number | null
  fisik: number | null
  tglSO: string | null
  selisih: number | null
  statusSO: 'BELUM' | 'KURANG' | 'LEBIH' | 'SESUAI'
  stokKini: number | null
  restock: Restock['status']
  pakaiPerHari: number | null
  habisDalam: number | null
  tanggalPesan: string | null
  saranQty: number
  harga: number | null
  nilaiSelisih: number | null
  masuk: number
  keluar: number
  terakhirGerak: string | null
}
export interface RiwayatDoc {
  id: string
  jenis: Jenis
  noDok: string
  tanggal: string
  petugas: string
  pihak: string
  tujuan: Tujuan | null
  items: { nama: string; qty: number; satuan: string }[]
}
export interface RiwayatSo {
  tanggal: string
  entri: { id: string; nama: string; qty: number; satuan: string; lokasi: string; petugas: string }[]
}
export interface Dashboard {
  periode: { hari: number; dari: string; sampai: string }
  punyaHarga: boolean
  kpi: {
    barangAktif: number
    perluRestock: number
    segera: number
    selisihKurang: number
    selisihLebih: number
    nilaiKurang: number | null
    nilaiStok: number | null
    akurasi: number | null
    akurasiSebelum: number | null
    masukQty: number
    masukTrx: number
    keluarQty: number
    keluarTrx: number
    opnameTerakhir: string | null
  }
  keluarPerTujuan: { tujuan: Tujuan; label: string; qty: number; trx: number; nilai: number | null }[]
  harian: { tanggal: string; masuk: number; keluar: number; so: number; masukTrx: number; keluarTrx: number }[]
  sesiSO: { tanggal: string; dihitung: number; sesuai: number; entri: number; akurasi: number | null }[]
  items: DashItem[]
  pic: { nama: string; trxMasuk: number; qtyMasuk: number; trxKeluar: number; qtyKeluar: number; entriSO: number; totalQty: number }[]
  supplier: { nama: string; kiriman: number; barisDicek: number; sesuai: number; persen: number | null; rataKirimHari: number | null }[]
  jadwal: { tanggal: string; barang: string[] }[]
  insight: { level: Level; judul: string; isi: string }[]
  riwayat: { docs: RiwayatDoc[]; so: RiwayatSo[] }
  fetchedAt?: string
}
