const pad = (n: number) => String(n).padStart(2, '0')

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function nowStamp(): string {
  const d = new Date()
  return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function uid(): string {
  const r = crypto.getRandomValues(new Uint32Array(2))
  return Date.now().toString(36) + r[0].toString(36) + r[1].toString(36).slice(0, 4)
}

export function docNumber(prefix: string): string {
  const d = new Date()
  const code = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().slice(0, 4).padStart(4, '0')
  return `${prefix}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${code}`
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export function tanggalPanjang(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ymd
  return `${d} ${BULAN[m - 1]} ${y}`
}

export function fmtQty(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-'
  return Number.isInteger(n) ? String(n) : n.toLocaleString('id-ID', { maximumFractionDigits: 3 })
}

export function vibrate(ms = 40) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* abaikan */
  }
}

let audioCtx: AudioContext | null = null
export function beep() {
  try {
    audioCtx ??= new AudioContext()
    const o = audioCtx.createOscillator()
    const g = audioCtx.createGain()
    o.frequency.value = 1100
    g.gain.value = 0.08
    o.connect(g)
    g.connect(audioCtx.destination)
    o.start()
    o.stop(audioCtx.currentTime + 0.09)
  } catch {
    /* abaikan */
  }
}

export function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

/** "2 botol (4000 gr)" kalau diketik dalam satuan lain, selain itu "4000 gr". */
export function qtyLabel(qty: number, satuan: string, unit?: { satuan: string; qty: number } | null): string {
  if (unit && unit.satuan !== satuan) return `${fmtQty(unit.qty)} ${unit.satuan} (${fmtQty(qty)} ${satuan})`
  return `${fmtQty(qty)} ${satuan}`.trim()
}

/** Tampilkan jumlah dasar dengan satuan besar bila ada: 4350 gr -> "2 botol + 350 gr". */
export function pecahSatuan(qty: number, satuan: string, konversi?: { satuan: string; isi: number }[]): string {
  const besar = (konversi ?? []).filter((k) => k.isi > 1).sort((a, b) => b.isi - a.isi)
  if (!besar.length || qty <= 0) return `${fmtQty(qty)} ${satuan}`
  const parts: string[] = []
  let sisa = qty
  for (const k of besar) {
    const n = Math.floor(sisa / k.isi + 1e-9)
    if (n > 0) {
      parts.push(`${n} ${k.satuan}`)
      sisa = +(sisa - n * k.isi).toFixed(3)
    }
  }
  if (sisa > 0 || !parts.length) parts.push(`${fmtQty(sisa)} ${satuan}`)
  return parts.join(' + ')
}

export function addDays(ymd: string, n: number): string {
  const d = new Date(ymd + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
