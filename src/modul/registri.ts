// Registri modul & widget Portal Operasional.
// Modul bawaan (Persediaan, SDM) dan modul komunitas didaftarkan lewat jalur yang sama: daftarModul().
// Definisi yang salah hanya memunculkan console.warn berbahasa Indonesia, aplikasi tidak crash.
import { useSyncExternalStore, type ComponentType } from 'react'
import { emit, peringatan } from './peristiwa'

export type StatusModul = 'Aktif' | 'Kerangka'

/** Props untuk tampilan React (modul bawaan). */
export interface TampilanProps {
  ke: (halaman: string) => void
}

export interface TampilanDef {
  judul: string
  ikon?: string
  /** Modul bawaan: komponen React (boleh lazy). */
  komponen?: ComponentType<TampilanProps>
  /** Modul komunitas: HTML statis yang dimasukkan sekali. */
  html?: string
  /** Modul komunitas: dipanggil setiap kali tampilan dibuka. Boleh async. */
  render?: (el: HTMLElement, ctx: KonteksModul) => unknown
}

/** [idTampilan, label, ikon, opsi?] — opsi 'slot' (abu-abu) atau 'q' (penanda jumlah antrean). */
export type NavItem = [string, string, string, ('slot' | 'q')?]
/** [judul bagian, item[]] */
export type NavBagian = [string, NavItem[]]
/** [idTampilan | 'portal' | 'menu' | 'tambah' | 'scan', label?, ikon?] */
export type TabItem = [string, string?, string?]
/** [idTampilan, label, ikon, warna] */
export type MenuItem = [string, string, string, string]

export interface ModulDef {
  id: string
  nama: string
  ket?: string
  status?: StatusModul
  label?: string
  gradasi?: [string, string]
  mesh?: string
  ikon?: string
  beranda?: string
  angka?: (() => [string | number, string]) | [string | number, string]
  tampilan?: Record<string, TampilanDef>
  nav?: NavBagian[]
  tab?: TabItem[]
  menu?: MenuItem[]
  /** Aksi cepat (lembar tombol +): [idTampilan, label, ikon, warna] */
  aksi?: MenuItem[]
  tombolKirim?: boolean
  urutan?: number
  saatBuka?: (ctx: KonteksModul) => unknown
  saatTutup?: (ctx: KonteksModul) => unknown
  saatKirim?: (items: ItemAntrean[], ctx: KonteksModul) => Promise<unknown> | unknown
  /** Hanya di manifest: modul "stub" yang skripnya dimuat saat kartu diketuk. */
  skrip?: string
}

export interface Modul extends Required<Pick<ModulDef, 'id' | 'nama' | 'ket' | 'status' | 'label' | 'ikon' | 'urutan' | 'tombolKirim'>> {
  def: ModulDef
  tampilan: Record<string, TampilanDef>
  nav: NavBagian[]
  tab: TabItem[]
  menu: MenuItem[]
  aksi: MenuItem[]
  beranda: string
  gaya: { kelas: string; style?: string }
  stub: boolean
}

export interface ItemAntrean {
  id: string
  modul: string
  data: unknown
  waktu: string
}

export interface KonteksWidget {
  el: HTMLElement
  widget: string
  kerangka: (n?: number) => string
  gagal: (sumber: string) => void
  muatUlang: () => void
  toast: (pesan: string) => void
  ambilJSON: <T = unknown>(url: string) => Promise<T>
}

export interface WidgetDef {
  id: string
  judul?: string
  kelas?: string
  urutan?: number
  interval?: number
  /** Widget React (bawaan). */
  komponen?: ComponentType
  /** Widget komunitas: isi `el`. Boleh mengembalikan fungsi pembersih. */
  muat?: (el: HTMLElement, ctx: KonteksWidget) => unknown
  perbarui?: (el: HTMLElement, ctx: KonteksWidget) => unknown
}

/** Konteks yang diterima modul komunitas (dibangun di konteks.ts). */
export interface KonteksModul {
  modul: string
  versi: string
  [k: string]: unknown
}

export const VERSI_PORTAL = '1.0.0'
const ID_RE = /^[a-z][a-z0-9-]{0,31}$/
const ID_TERLARANG = new Set(['portal', 'menu', 'scan', 'tambah'])
const WARNA_RE = /^[#a-zA-Z0-9(),.%\s-]+$/

const MODUL = new Map<string, Modul>()
const WIDGET: WidgetDef[] = []

// ---- langganan React ----
let versiModul = 0
let versiWidget = 0
const pendengar = new Set<() => void>()
function berubah(jenis: 'modul' | 'widget') {
  if (jenis === 'modul') versiModul++
  else versiWidget++
  pendengar.forEach((f) => f())
}
const langganan = (f: () => void) => {
  pendengar.add(f)
  return () => {
    pendengar.delete(f)
  }
}
let cacheModul: Modul[] = []
let cacheModulV = -1
let cacheWidget: WidgetDef[] = []
let cacheWidgetV = -1

export function daftarModulUrut(): Modul[] {
  if (cacheModulV !== versiModul) {
    cacheModul = [...MODUL.values()].sort((a, b) => a.urutan - b.urutan)
    cacheModulV = versiModul
  }
  return cacheModul
}
export function daftarWidgetUrut(): WidgetDef[] {
  if (cacheWidgetV !== versiWidget) {
    cacheWidget = [...WIDGET].sort((a, b) => (a.urutan ?? 100) - (b.urutan ?? 100))
    cacheWidgetV = versiWidget
  }
  return cacheWidget
}
export const useDaftarModul = () => useSyncExternalStore(langganan, daftarModulUrut)
export const useDaftarWidget = () => useSyncExternalStore(langganan, daftarWidgetUrut)
export const ambilModul = (id: string) => MODUL.get(id)

/** Nilai CSS "--g" (gradasi mesh) dari dua warna. */
export function gradasiStyle(a: string, b: string): string {
  return `--g:radial-gradient(55% 60% at 25% 75%,${a} 0,transparent 70%),radial-gradient(50% 55% at 80% 30%,${b} 0,transparent 72%),radial-gradient(70% 70% at 50% 10%,color-mix(in oklab,${a} 35%,#fff) 0,transparent 70%),color-mix(in oklab,${a} 55%,${b})`
}

/** Validasi + normalisasi definisi modul. */
export function daftarModul(def: ModulDef): boolean {
  if (!def || typeof def !== 'object') return gagal('daftarModul butuh objek definisi.')
  const { id, nama } = def
  if (typeof id !== 'string' || !ID_RE.test(id)) return gagal(`id modul "${id}" tidak valid (huruf kecil/angka/-, diawali huruf, maks. 32).`)
  if (ID_TERLARANG.has(id)) return gagal(`id modul "${id}" sudah dipakai portal.`)
  const lama = MODUL.get(id)
  if (lama && !lama.stub) return gagal(`Modul "${id}" sudah terdaftar.`)
  if (typeof nama !== 'string' || !nama.trim()) return gagal(`Modul "${id}" butuh nama.`)
  const stub = !def.tampilan && !!def.skrip
  const tampilan: Record<string, TampilanDef> = {}
  for (const [k, t] of Object.entries(def.tampilan ?? {})) {
    if (!ID_RE.test(k)) {
      peringatan(`Tampilan "${id}:${k}" diabaikan: id tidak valid.`)
      continue
    }
    if (!t || typeof t.judul !== 'string' || !(t.komponen || t.html || typeof t.render === 'function')) {
      peringatan(`Tampilan "${id}:${k}" diabaikan: butuh judul dan komponen/html/render.`)
      continue
    }
    tampilan[k] = t
  }
  const ids = Object.keys(tampilan)
  if (!stub && !ids.length) return gagal(`Modul "${id}" tidak punya tampilan yang valid.`)
  const ada = (v: string) => v in tampilan
  const beranda = def.beranda && ada(def.beranda) ? def.beranda : ids[0] ?? ''
  const nav: NavBagian[] = Array.isArray(def.nav)
    ? def.nav
        .filter((b) => Array.isArray(b) && typeof b[0] === 'string' && Array.isArray(b[1]))
        .map(([j, items]) => [j, items.filter((it) => Array.isArray(it) && (ada(it[0]) || it[3] === 'slot'))] as NavBagian)
    : [[nama, ids.map((v) => [v, tampilan[v].judul, tampilan[v].ikon ?? 'doc'] as NavItem)]]
  const tabKhusus = new Set(['portal', 'menu', 'tambah', 'scan'])
  const tab: TabItem[] = Array.isArray(def.tab)
    ? def.tab.filter((t) => Array.isArray(t) && (tabKhusus.has(t[0]) || ada(t[0])))
    : [...ids.slice(0, 3).map((v) => [v, tampilan[v].judul, tampilan[v].ikon ?? 'doc'] as TabItem), ['portal', 'Portal', 'grid']]
  const [g1, g2] = Array.isArray(def.gradasi) ? def.gradasi : []
  const gaya =
    g1 && g2 && WARNA_RE.test(g1) && WARNA_RE.test(g2)
      ? { kelas: 'mesh', style: gradasiStyle(g1, g2) }
      : { kelas: `mesh ${/^g-[a-z]+$/.test(def.mesh ?? '') ? def.mesh : 'g-brand'}` }
  const m: Modul = {
    id,
    nama: nama.trim(),
    ket: def.ket ?? '',
    status: def.status === 'Kerangka' ? 'Kerangka' : 'Aktif',
    label: def.label ?? (def.status === 'Kerangka' ? 'Dikembangkan komunitas' : 'Modul tambahan'),
    ikon: def.ikon ?? 'grid',
    urutan: typeof def.urutan === 'number' ? def.urutan : 100,
    tombolKirim: def.tombolKirim !== false,
    def,
    tampilan,
    nav,
    tab,
    menu: Array.isArray(def.menu) ? def.menu.filter((x) => Array.isArray(x) && ada(x[0])) : [],
    aksi: Array.isArray(def.aksi) ? def.aksi.filter((x) => Array.isArray(x) && ada(x[0])) : [],
    beranda,
    gaya,
    stub,
  }
  MODUL.set(id, m)
  berubah('modul')
  emit('modul:daftar', { modul: id })
  return true
}

export function daftarWidget(def: WidgetDef): boolean {
  if (!def || typeof def.id !== 'string' || !/^[a-zA-Z][\w-]{0,40}$/.test(def.id)) return gagal('Widget butuh id yang valid.')
  if (WIDGET.some((w) => w.id === def.id)) return gagal(`Widget "${def.id}" sudah terdaftar.`)
  if (!def.komponen && typeof def.muat !== 'function') return gagal(`Widget "${def.id}" butuh fungsi muat(el, ctx).`)
  if (def.interval !== undefined && !(def.interval >= 250)) {
    peringatan(`Widget "${def.id}": interval minimal 250 ms, diabaikan.`)
    def = { ...def, interval: undefined }
  }
  WIDGET.push(def)
  berubah('widget')
  emit('widget:daftar', { widget: def.id })
  return true
}

function gagal(pesan: string): false {
  peringatan(pesan)
  return false
}

// ---------------- Pemuatan skrip & manifest ----------------
const skripDimuat = new Map<string, Promise<void>>()

/** Muat skrip modul. Demi keamanan hanya dari alamat aplikasi ini sendiri (bukan situs lain). */
export function muatSkrip(url: string, dasar = location.href): Promise<void> {
  let u: URL
  try {
    u = new URL(url, dasar)
  } catch {
    peringatan(`Alamat skrip tidak valid: ${url}`)
    return Promise.reject(new Error('url'))
  }
  if (u.origin !== location.origin) {
    peringatan(`Skrip dari situs lain ditolak: ${u.href}. Salin modul ke folder public/modul/ aplikasi ini.`)
    return Promise.reject(new Error('origin'))
  }
  const kunci = u.href
  let p = skripDimuat.get(kunci)
  if (!p) {
    p = new Promise<void>((ok, no) => {
      const s = document.createElement('script')
      s.src = kunci
      s.async = true
      s.onload = () => ok()
      s.onerror = () => {
        skripDimuat.delete(kunci)
        peringatan(`Skrip gagal dimuat: ${kunci}`)
        no(new Error('muat'))
      }
      document.head.appendChild(s)
    })
    skripDimuat.set(kunci, p)
  }
  return p
}

interface Manifest {
  modul?: ModulDef[]
  skrip?: string | string[]
  widget?: WidgetDef[]
}

/** Baca berkas pengaturan modul (modul.json). */
export async function muatManifest(sumber: string | Manifest | Manifest[], opsi: { diam?: boolean } = {}): Promise<boolean> {
  let data: unknown = sumber
  let dasar = location.href
  if (typeof sumber === 'string') {
    try {
      const u = new URL(sumber, location.href)
      if (u.origin !== location.origin) return gagal(`Berkas pengaturan modul dari situs lain ditolak: ${u.href}`)
      dasar = u.href
      const r = await fetch(u.href, { cache: 'no-cache' })
      if (!r.ok) {
        if (!opsi.diam) peringatan(`Berkas pengaturan modul tidak ditemukan: ${u.href}`)
        return false
      }
      const tipe = r.headers.get('content-type') ?? ''
      if (!tipe.includes('json')) return false // SPA fallback (index.html), anggap tidak ada
      data = await r.json()
    } catch (e) {
      if (!opsi.diam) peringatan('Berkas pengaturan modul gagal dibaca.', e)
      return false
    }
  }
  const daftar: unknown[] = Array.isArray(data) ? data : [data]
  for (const m of daftar) {
    if (!m || typeof m !== 'object') continue
    const mf = m as Manifest & ModulDef
    if (typeof mf.id === 'string') {
      daftarDariManifest(mf, dasar)
      continue
    }
    for (const d of mf.modul ?? []) daftarDariManifest(d, dasar)
    const sk = typeof mf.skrip === 'string' ? [mf.skrip] : Array.isArray(mf.skrip) ? mf.skrip : []
    await Promise.allSettled(sk.map((s) => muatSkrip(s, dasar)))
  }
  return true
}

function daftarDariManifest(d: ModulDef, dasar: string) {
  if (d.skrip && !d.tampilan) {
    const sk = new URL(d.skrip, dasar).href
    daftarModul({ ...d, skrip: sk })
  } else daftarModul(d)
}

/** Untuk modul stub: unduh skripnya saat kartu diketuk. */
export async function pastikanDimuat(id: string): Promise<Modul | undefined> {
  const m = MODUL.get(id)
  if (!m || !m.stub || !m.def.skrip) return m
  try {
    await muatSkrip(m.def.skrip)
  } catch {
    return undefined
  }
  const baru = MODUL.get(id)
  if (!baru || baru.stub) {
    peringatan(`Skrip modul "${id}" tidak memanggil daftarModul dengan id yang sama.`)
    return undefined
  }
  return baru
}
