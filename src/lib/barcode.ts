// Cari nama barang dari kode barcode lewat Open Food Facts (database terbuka & gratis, tanpa kunci API).
// Hanya untuk barang kemasan bermerek (susu, sirup, minuman, dll). Barang curah biasanya tidak ada.

export interface HasilBarcode {
  nama: string
  satuan?: string
}

export const bisaDicari = (kode: string) => /^\d{8,14}$/.test(kode.trim())

export async function cariBarcode(kode: string): Promise<HasilBarcode | null> {
  if (!bisaDicari(kode)) return null
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 7000)
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${kode.trim()}.json?fields=product_name,product_name_id,brands,quantity`, {
      signal: ctrl.signal,
    })
    if (!r.ok) return null
    const j = await r.json()
    const p = j?.product
    if (j?.status !== 1 || !p) return null
    const nama = String(p.product_name_id || p.product_name || '').trim()
    if (!nama) return null
    const merek = String(p.brands || '').split(',')[0].trim()
    const q = String(p.quantity || '').toLowerCase()
    const satuan = /\bml\b|\bl\b|liter/.test(q) ? 'ml' : /\bg\b|gr|gram|\bkg\b/.test(q) ? 'gr' : undefined
    return { nama: merek && !nama.toLowerCase().includes(merek.toLowerCase()) ? `${merek} ${nama}` : nama, satuan }
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}
