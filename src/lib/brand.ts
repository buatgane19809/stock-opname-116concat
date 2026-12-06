// Branding aplikasi: nama usaha, nama outlet, warna & logo.
// Bisa diubah dari menu Pengaturan di aplikasi (tersimpan di tab Pengaturan Google Sheet),
// jadi tiap pemakai punya tampilan sendiri tanpa mengubah kode. Nilai bawaan dari .env.
const DEFAULT = {
  name: import.meta.env.VITE_APP_NAME || 'Stock Opname',
  tagline: import.meta.env.VITE_APP_TAGLINE || 'Stock opname & mutasi gudang',
  color: import.meta.env.VITE_THEME_COLOR || '#6F4E37',
  logo: __APP_LOGO__,
}

export const brand = { ...DEFAULT, outlet: '' }

export const WARNA_PILIHAN = ['#6F4E37', '#1F2937', '#B91C1C', '#C2410C', '#B45309', '#15803D', '#0F766E', '#1D4ED8', '#6D28D9', '#BE185D']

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
    brand.logo = p.Logo?.startsWith('data:image/') ? p.Logo : DEFAULT.logo
    try {
      localStorage.setItem(LS, JSON.stringify(brand))
    } catch {
      /* penyimpanan penuh: abaikan */
    }
  }
  document.documentElement.style.setProperty('--brand', brand.color)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', brand.color)
  document.title = brand.outlet ? `${brand.name} - ${brand.outlet}` : brand.name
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
