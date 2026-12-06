// Data Induk (barang, petugas, pemasok).
// - Daftar diambil dari server lalu disimpan di HP (tetap bisa dilihat tanpa internet).
// - Perubahan masuk antrean dulu, lalu dikirim bersama tombol "Kirim hasil".
// - Tidak ada hapus: hanya Aktif = TIDAK.
import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { antreDaftar, antreTambah } from '../modul/antrean'
import type { ItemAntrean } from '../modul/registri'
import { emit } from '../modul/peristiwa'
import { api } from './api'
import { store } from './store'

export type JenisInduk = 'barang' | 'petugas' | 'pemasok'

export interface BarangInduk {
  sku: string
  nama: string
  satuan: string
  kategori: string
  stokAwal: number | null
  min: number | null
  aktif: boolean
  satuan2: string
  isi2: number | null
  satuan3: string
  isi3: number | null
  hargaBeli: number | null
  stok?: number | null
}
export interface PetugasInduk {
  nama: string
  aktif: boolean
  adaPin?: boolean
  pin?: string
}
export interface PemasokInduk {
  nama: string
  wa: string
  ket: string
  aktif: boolean
}
export type BarisInduk = Record<string, unknown> & { aktif: boolean; kunciLama?: string }

export interface LaporanInduk {
  diubah: number
  ditambah: number
  dilewati: { kunci: string; alasan: string }[]
}

export const KUNCI_FIELD: Record<JenisInduk, string> = { barang: 'sku', petugas: 'nama', pemasok: 'nama' }
const MODUL = 'persediaan'
const awalan = (j: JenisInduk) => `induk:${j}:`
export const kunciDari = (j: JenisInduk, r: Record<string, unknown>) => String(r[KUNCI_FIELD[j]] ?? '').trim()

// ---------- cache daftar di HP ----------
const cache = new Map<JenisInduk, BarisInduk[] | null>()
const pendengar = new Set<() => void>()
let versi = 0
const beritahu = () => {
  versi++
  pendengar.forEach((f) => f())
}

async function token() {
  const s = await store.getSession()
  if (!s) throw new Error('Silakan login dulu.')
  return s.token
}

/** Ambil daftar dari server (kalau gagal: pakai simpanan terakhir di HP). */
export async function muatInduk(j: JenisInduk): Promise<{ data: BarisInduk[]; dariHp: boolean }> {
  try {
    const r = await api.induk<BarisInduk>(await token(), j)
    cache.set(j, r.data)
    await set(`induk_${j}`, r.data)
    beritahu()
    return { data: r.data, dariHp: false }
  } catch (e) {
    const lama = (await get<BarisInduk[]>(`induk_${j}`)) ?? null
    if (!lama) throw e
    cache.set(j, lama)
    beritahu()
    return { data: lama, dariHp: true }
  }
}

/** Perubahan yang belum terkirim, per kunci. */
export function tertunda(j: JenisInduk): Map<string, BarisInduk> {
  const m = new Map<string, BarisInduk>()
  for (const it of antreDaftar(MODUL)) if (it.id.startsWith(awalan(j))) m.set(it.id.slice(awalan(j).length).toUpperCase(), it.data as BarisInduk)
  return m
}

/** Daftar dari server + perubahan yang masih di antrean (supaya tampilan langsung berubah). */
export function gabung(j: JenisInduk, dasar: BarisInduk[]): (BarisInduk & { _tertunda?: boolean })[] {
  const t = tertunda(j)
  const out: (BarisInduk & { _tertunda?: boolean })[] = dasar.map((r) => {
    const k = kunciDari(j, r).toUpperCase()
    const ubah = t.get(k)
    if (!ubah) return r
    t.delete(k)
    return { ...r, ...ubah, _tertunda: true }
  })
  // Perubahan dengan kunciLama (ganti kode) atau data baru
  for (const [, ubah] of t) {
    const lama = ubah.kunciLama ? out.findIndex((r) => kunciDari(j, r).toUpperCase() === ubah.kunciLama!.toUpperCase()) : -1
    if (lama >= 0) out[lama] = { ...out[lama], ...ubah, _tertunda: true }
    else out.push({ ...ubah, _tertunda: true })
  }
  return out
}

export const useVersiInduk = () =>
  useSyncExternalStore(
    (f) => {
      pendengar.add(f)
      return () => pendengar.delete(f)
    },
    () => versi,
  )

/** Simpan perubahan ke antrean. Perubahan untuk kunci yang sama digabung. */
export function simpanInduk(j: JenisInduk, data: BarisInduk) {
  const kunciAntre = (data.kunciLama || kunciDari(j, data)).toUpperCase()
  const id = awalan(j) + kunciAntre
  const lama = antreDaftar(MODUL).find((x) => x.id === id)?.data as BarisInduk | undefined
  antreTambah(MODUL, id, { ...(lama ?? {}), ...data })
  beritahu()
}

/** Dipanggil tombol "Kirim hasil" (lewat antrean modul Persediaan). */
export async function kirimInduk(items: ItemAntrean[]) {
  const perJenis = new Map<JenisInduk, Record<string, unknown>[]>()
  for (const it of items) {
    const j = it.id.split(':')[1] as JenisInduk
    if (!it.id.startsWith('induk:') || !KUNCI_FIELD[j]) continue
    perJenis.set(j, [...(perJenis.get(j) ?? []), it.data as Record<string, unknown>])
  }
  const t = await token()
  const dilewati: string[] = []
  for (const [j, data] of perJenis) {
    const r = await api.indukBatch(t, j, data)
    dilewati.push(...r.dilewati.map((d) => `${d.kunci} (${d.alasan})`))
    void muatInduk(j).catch(() => {})
  }
  emit('induk:terkirim', { dilewati })
  return dilewati
}
