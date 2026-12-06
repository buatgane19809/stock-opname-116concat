// Bus peristiwa sederhana yang dipakai bersama semua modul.
// Nama peristiwa: modul:buka, tampilan:tampil, tema:ganti, brand:ganti, antrean:kirim, antrean:ubah.

type Fn = (data: unknown) => void
const pendengar = new Map<string, Set<Fn>>()

export function peringatan(pesan: string, ...x: unknown[]) {
  console.warn('[Portal] ' + pesan, ...x)
}

/** Dengarkan peristiwa. Mengembalikan fungsi untuk berhenti mendengarkan. */
export function on(ev: string, fn: Fn): () => void {
  if (typeof fn !== 'function') {
    peringatan(`on("${ev}") butuh fungsi.`)
    return () => {}
  }
  let s = pendengar.get(ev)
  if (!s) pendengar.set(ev, (s = new Set()))
  s.add(fn)
  return () => {
    s.delete(fn)
  }
}

export function emit(ev: string, data?: unknown) {
  pendengar.get(ev)?.forEach((fn) => {
    try {
      fn(data)
    } catch (e) {
      peringatan(`Pendengar "${ev}" galat:`, e)
    }
  })
}
