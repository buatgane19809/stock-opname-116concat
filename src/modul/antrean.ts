// Antrean kirim bersama untuk modul komunitas. Disimpan di IndexedDB supaya tidak hilang saat halaman dimuat ulang.
// (Modul Persediaan memakai antrean opname/dokumen sendiri di lib/store.ts, tapi dikirim lewat tombol yang sama.)
import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { emit, peringatan } from './peristiwa'
import type { ItemAntrean, KonteksModul } from './registri'

const KUNCI = 'antrean_modul'
let isi: ItemAntrean[] = []
const pendengar = new Set<() => void>()

function ubah(baru: ItemAntrean[]) {
  isi = baru
  void set(KUNCI, isi).catch((e) => peringatan('Antrean gagal disimpan di HP.', e))
  pendengar.forEach((f) => f())
  emit('antrean:ubah', { jumlah: isi.length })
}

export async function muatAntrean() {
  try {
    isi = (await get<ItemAntrean[]>(KUNCI)) ?? []
  } catch {
    isi = []
  }
  pendengar.forEach((f) => f())
}

export const antreTambah = (modul: string, id: string, data: unknown): number => {
  if (typeof id !== 'string' || !id) {
    peringatan('antrean.tambah butuh id teks.')
    return isi.length
  }
  ubah([...isi.filter((x) => !(x.modul === modul && x.id === id)), { id, modul, data, waktu: new Date().toISOString() }])
  return isi.length
}
export const antreHapus = (modul: string, id: string) => ubah(isi.filter((x) => !(x.modul === modul && x.id === id)))
export const antreDaftar = (modul?: string) => (modul ? isi.filter((x) => x.modul === modul) : [...isi])
export const antreJumlah = (modul?: string) => (modul ? isi.filter((x) => x.modul === modul).length : isi.length)

export const useJumlahAntreanModul = () =>
  useSyncExternalStore(
    (f) => {
      pendengar.add(f)
      return () => pendengar.delete(f)
    },
    () => isi.length,
  )

type Pengirim = (items: ItemAntrean[], ctx: KonteksModul | string) => unknown
const pengirim = new Map<string, Pengirim>()

/** Pasang pengirim untuk modul tertentu ('*' = semua modul tanpa pengirim sendiri). */
export function daftarKirim(modul: string, fn: Pengirim) {
  if (typeof fn !== 'function') return peringatan('saatKirim butuh fungsi.')
  pengirim.set(modul, fn)
}

/** Kirim isi antrean modul komunitas. Item yang gagal tetap di antrean. */
export async function kirimAntreanModul(ctxDari: (modul: string) => KonteksModul): Promise<{ terkirim: number; gagal: string[] }> {
  const perModul = new Map<string, ItemAntrean[]>()
  for (const it of isi) perModul.set(it.modul, [...(perModul.get(it.modul) ?? []), it])
  let terkirim = 0
  const gagal: string[] = []
  for (const [modul, items] of perModul) {
    const fn = pengirim.get(modul) ?? pengirim.get('*')
    try {
      if (fn) await fn(items, pengirim.has(modul) ? ctxDari(modul) : modul)
      const ids = new Set(items.map((x) => x.id))
      ubah(isi.filter((x) => !(x.modul === modul && ids.has(x.id))))
      terkirim += items.length
    } catch (e) {
      peringatan(`Pengiriman modul "${modul}" gagal:`, e)
      gagal.push(modul)
    }
  }
  emit('antrean:kirim', { jumlah: terkirim, gagal, item: terkirim })
  return { terkirim, gagal }
}
