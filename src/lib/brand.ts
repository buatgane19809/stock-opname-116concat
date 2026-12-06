// Branding aplikasi: nama usaha, nama outlet, warna & logo.
// Bisa diubah dari menu Pengaturan di aplikasi (tersimpan di tab Pengaturan Google Sheet),
// jadi tiap pemakai punya tampilan sendiri tanpa mengubah kode. Nilai bawaan dari .env.
const DEFAULT = {
  name: import.meta.env.VITE_APP_NAME || 'Stock Opname',
  tagline: import.meta.env.VITE_APP_TAGLINE || 'Stock opname & mutasi gudang',
  color: import.meta.env.VITE_THEME_COLOR || '#0A84FF',
  color2: '#FF5E7E',
  logo: __APP_LOGO__,
}

export const brand = { ...DEFAULT, outlet: '' }

export const WARNA_PILIHAN = ['#6F4E37', '#1F2937', '#B91C1C', '#C2410C', '#B45309', '#15803D', '#0F766E', '#1D4ED8', '#6D28D9', '#BE185D']

/** Pasangan warna siap pakai (warna utama, warna kedua). */
export const PASANGAN_WARNA: [string, string, string][] = [
  ['Biru', '#0A84FF', '#FF5E7E'],
  ['Kopi', '#6F4E37', '#E8A15A'],
  ['Hijau', '#1FAF5A', '#C9E94A'],
  ['Ungu', '#7C3AED', '#FF5E9C'],
  ['Merah', '#E11D48', '#FFB020'],
]

/** Inisial nama usaha untuk logo cadangan, mis. "Kopi Kamu" -> "KK". */
export function inisial(nama: string): string {
  return (
    nama
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  )
}

type Pendengar = () => void
const pendengarBrand = new Set<Pendengar>()
/** Berlangganan perubahan brand (dipakai hook useBrand). */
export function langgananBrand(fn: Pendengar) {
  pendengarBrand.add(fn)
  return () => {
    pendengarBrand.delete(fn)
  }
}
let versiBrand = 0
export const versi = () => versiBrand

const LS = 'brand_v1'

export function isColor(c: string | undefined): c is string {
  return !!c && /^#[0-9a-fA-F]{6}$/.test(c.trim())
}

/** Terapkan pengaturan (dari Sheet) ke tampilan & simpan untuk pembukaan berikutnya. */
export function applyBrand(p?: Record<string, string>) {
  if (p) {
    brand.name = p.Nama_Usaha?.trim() || DEFAULT.name
    brand.outlet = p.Nama_Outlet?.trim() || ''
    brand.tagline = brand.outlet || p.Tagline?.trim() || DEFAULT.tagline
    brand.color = isColor(p.Warna_Tema) ? p.Warna_Tema.trim() : DEFAULT.color
    brand.color2 = isColor(p.Warna_Kedua) ? p.Warna_Kedua.trim() : DEFAULT.color2
    brand.logo = p.Logo?.startsWith('data:image/') ? p.Logo : DEFAULT.logo
    try {
      localStorage.setItem(LS, JSON.stringify(brand))
    } catch {
      /* penyimpanan penuh: abaikan */
    }
  }
  document.documentElement.style.setProperty('--brand', brand.color)
  document.documentElement.style.setProperty('--brand2', brand.color2 || DEFAULT.color2)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', brand.color)
  document.title = brand.outlet ? `${brand.name} - ${brand.outlet}` : brand.name
  versiBrand++
  pendengarBrand.forEach((fn) => fn())
}

/** Pratinjau warna tanpa menyimpan (dipakai halaman Pengaturan saat memilih warna). */
export function pratinjauWarna(c1: string, c2: string) {
  document.documentElement.style.setProperty('--brand', c1)
  document.documentElement.style.setProperty('--brand2', c2)
}

/** Dipanggil sekali saat aplikasi dibuka: pakai tampilan terakhir yang tersimpan di HP. */
export function applyBrandColor() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS) || 'null')
    if (saved && typeof saved === 'object') Object.assign(brand, saved)
  } catch {
    /* abaikan */
  }
  applyBrand()
}
