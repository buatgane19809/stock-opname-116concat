// Pembaca CSV kecil (tanpa pustaka): mendukung tanda kutip, pemisah koma / titik koma / tab (dideteksi otomatis).

export function deteksiPemisah(teks: string): string {
  const baris = teks.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const hitung = (c: string) => baris.split(c).length - 1
  return [';', ',', '\t'].reduce((a, b) => (hitung(b) > hitung(a) ? b : a), ',')
}

export function bacaCsv(teks: string): string[][] {
  const sep = deteksiPemisah(teks)
  const out: string[][] = []
  let row: string[] = []
  let sel = ''
  let kutip = false
  const t = teks.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (kutip) {
      if (c === '"' && t[i + 1] === '"') {
        sel += '"'
        i++
      } else if (c === '"') kutip = false
      else sel += c
    } else if (c === '"') kutip = true
    else if (c === sep) {
      row.push(sel)
      sel = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(sel)
      if (row.some((x) => x.trim())) out.push(row)
      row = []
      sel = ''
    } else sel += c
  }
  row.push(sel)
  if (row.some((x) => x.trim())) out.push(row)
  return out.map((r) => r.map((x) => x.trim()))
}

/** "Rp 12.500" / "12.500,5" / "12,500.5" -> angka. Kosong -> ''. */
export function angkaLonggar(s: string): number | '' | null {
  const t = s.replace(/rp/i, '').replace(/\s/g, '')
  if (!t) return ''
  let n = t
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) n = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) n = t.replace(/,/g, '')
  else n = t.replace(',', '.')
  const v = Number(n)
  return isNaN(v) ? null : v
}
