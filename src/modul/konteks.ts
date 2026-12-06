// Konteks (ctx) untuk modul & widget komunitas, plus window.Portal.
// Semua interval / pendengar yang dipasang lewat ctx otomatis dibersihkan saat modul ditutup.
import { brand, inisial } from '../lib/brand'
import { pergi } from '../lib/rute'
import { antreDaftar, antreHapus, antreJumlah, antreTambah, daftarKirim } from './antrean'
import { daftarIkon, ikonHtml } from './ikon'
import { emit, on, peringatan } from './peristiwa'
import {
  VERSI_PORTAL,
  ambilModul,
  daftarModul,
  daftarModulUrut,
  daftarWidget,
  daftarWidgetUrut,
  gradasiStyle,
  muatManifest,
  muatSkrip,
  type KonteksModul,
} from './registri'

// ---- jembatan ke UI React (diisi App saat mulai) ----
let toastFn: (pesan: string) => void = (p) => console.info(p)
export const setToastPortal = (fn: (pesan: string) => void) => {
  toastFn = fn
}
export const toast = (pesan: string) => toastFn(String(pesan))

let kirimFn: () => Promise<void> = async () => {}
export const setKirimPortal = (fn: () => Promise<void>) => {
  kirimFn = fn
}

let modulAktif = 'portal'
let tampilanAktif = ''
export const setAktif = (m: string, t: string) => {
  modulAktif = m
  tampilanAktif = t
}

/** fetch JSON dengan batas waktu 7 detik. */
export async function ambilJSON<T = unknown>(url: string): Promise<T> {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), 7000)
  try {
    const r = await fetch(url, { signal: c.signal })
    if (!r.ok) throw new Error(String(r.status))
    return (await r.json()) as T
  } finally {
    clearTimeout(t)
  }
}

export function jeda<A extends unknown[]>(fn: (...a: A) => void, ms = 200) {
  let t: ReturnType<typeof setTimeout>
  return (...a: A) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...a), ms)
  }
}

function simpanLokal(kunci: string, nilai: unknown) {
  try {
    localStorage.setItem('portal:' + kunci, JSON.stringify(nilai))
  } catch {
    peringatan('Penyimpanan HP penuh.')
  }
}
function ambilLokal<T>(kunci: string, bawaan: T): T {
  try {
    const s = localStorage.getItem('portal:' + kunci)
    return s === null ? bawaan : (JSON.parse(s) as T)
  } catch {
    return bawaan
  }
}

export const brandSalinan = () => Object.freeze({ name: brand.name, c1: brand.color, c2: brand.color2, logo: brand.logo, inisial: inisial(brand.name) })

/** Lingkup pembersihan: semua yang dipasang dilepas sekaligus. */
export class Lingkup {
  private fns: (() => void)[] = []
  tambah(fn: unknown) {
    if (typeof fn === 'function') this.fns.push(fn as () => void)
  }
  bersihkan() {
    this.fns.splice(0).forEach((f) => {
      try {
        f()
      } catch (e) {
        peringatan('Pembersih galat:', e)
      }
    })
  }
}

/** Konteks untuk modul `id`. `lingkup` dibersihkan saat modul ditutup. */
export function buatKonteksModul(id: string, lingkup: Lingkup): KonteksModul {
  return {
    modul: id,
    versi: VERSI_PORTAL,
    toast,
    simpan: (k: string, v: unknown) => simpanLokal(`${id}:${k}`, v),
    ambil: <T,>(k: string, b: T) => ambilLokal(`${id}:${k}`, b),
    antrean: Object.freeze({
      tambah: (iid: string, data: unknown) => antreTambah(id, iid, data),
      jumlah: () => antreJumlah(id),
      daftar: () => antreDaftar(id),
      hapus: (iid: string) => antreHapus(id, iid),
    }),
    saatKirim: (fn: never) => daftarKirim(id, fn),
    buka: (m: string, t?: string) => pergi(m, t),
    ke: (t: string) => pergi(id, t),
    ambilJSON,
    get brand() {
      return brandSalinan()
    },
    ikon: ikonHtml,
    gradasi: gradasiStyle,
    jeda,
    on: (ev: string, fn: (d: unknown) => void) => {
      const lepas = on(ev, fn)
      lingkup.tambah(lepas)
      return lepas
    },
    interval: (fn: () => void, ms: number) => {
      const t = setInterval(fn, Math.max(250, ms))
      lingkup.tambah(() => clearInterval(t))
      return t
    },
    dengar: (target: EventTarget | null, ev: string, fn: EventListener, opsi?: AddEventListenerOptions) => {
      if (!target) return
      target.addEventListener(ev, fn, opsi)
      lingkup.tambah(() => target.removeEventListener(ev, fn, opsi))
    },
    bersihkan: (fn: () => void) => lingkup.tambah(fn),
    tampilanEl: (t: string) => document.querySelector<HTMLElement>(`[data-view="${id}:${t}"]`),
  }
}

/** API global untuk modul & widget komunitas (lihat docs/PANDUAN-MODUL.md). */
export function pasangPortalGlobal() {
  const api = {
    versi: VERSI_PORTAL,
    daftarModul,
    daftarWidget,
    daftarIkon,
    muatManifest,
    muatSkrip,
    on,
    off: () => peringatan('Pakai fungsi yang dikembalikan on() untuk berhenti mendengarkan.'),
    emit,
    toast,
    simpan: simpanLokal,
    ambil: ambilLokal,
    ambilJSON,
    jeda,
    ikon: ikonHtml,
    gradasi: gradasiStyle,
    get brand() {
      return brandSalinan()
    },
    antrean: Object.freeze({
      tambah: (id: string, data: unknown, modul?: string) => antreTambah(modul || modulAktif, id, data),
      jumlah: (modul?: string) => antreJumlah(modul),
      daftar: (modul?: string) => antreDaftar(modul),
      hapus: (id: string, modul?: string) => antreHapus(modul || modulAktif, id),
      kirim: () => kirimFn(),
    }),
    saatKirim: (a: unknown, b?: unknown) =>
      typeof a === 'function' ? daftarKirim('*', a as never) : daftarKirim(String(a), b as never),
    buka: (m: string, t?: string) => pergi(m, t),
    modul: () => daftarModulUrut().map(({ id, nama, status, stub }) => ({ id, nama, status, dimuat: !stub })),
    widget: () => daftarWidgetUrut().map(({ id, judul }) => ({ id, judul })),
    ada: (id: string) => !!ambilModul(id),
    get modulAktif() {
      return modulAktif
    },
    get tampilanAktif() {
      return tampilanAktif
    },
  }
  Object.defineProperty(window, 'Portal', { value: Object.freeze(api), configurable: false, writable: false })
}
