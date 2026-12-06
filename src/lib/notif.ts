// Saluran notifikasi gratis yang diatur di Vercel: Telegram, WA otomatis (OpenWA), ringkasan pagi.
// Status dicek sekali per sesi lalu disimpan, supaya tidak memanggil server terus-menerus.
import { api } from './api'
import { store } from './store'

export interface StatusNotif {
  wa: boolean
  telegram: boolean
  pagi: boolean
}
const KUNCI = 'notif_status'
let janji: Promise<StatusNotif> | null = null

export function statusNotif(paksa = false): Promise<StatusNotif> {
  const simpan = sessionStorage.getItem(KUNCI)
  if (!paksa && simpan) return Promise.resolve(JSON.parse(simpan))
  if (!paksa && janji) return janji
  janji = (async () => {
    const s = await store.getSession()
    if (!s || !navigator.onLine) return { wa: false, telegram: false, pagi: false }
    try {
      const r = await api.notifStatus(s.token)
      const st = { wa: r.wa, telegram: r.telegram, pagi: r.pagi }
      sessionStorage.setItem(KUNCI, JSON.stringify(st))
      return st
    } catch {
      return { wa: false, telegram: false, pagi: false }
    } finally {
      janji = null
    }
  })()
  return janji
}

/** Kirim WA: otomatis lewat OpenWA kalau sudah diatur, kalau tidak (atau gagal) buka wa.me seperti biasa.
 *  Hasil: 'otomatis' | 'link' | 'gagal' (gagal: ketukan berikutnya memakai wa.me). */
export async function kirimWaPintar(nomor: string, teks: string): Promise<'otomatis' | 'link' | 'gagal'> {
  const buka = () => {
    const t = encodeURIComponent(teks)
    window.open(nomor ? `https://wa.me/${nomor}?text=${t}` : `https://wa.me/?text=${t}`, '_blank', 'noopener')
    return 'link' as const
  }
  if (!nomor || !navigator.onLine) return buka()
  const st = sessionStorage.getItem(KUNCI)
  if (!st || !JSON.parse(st).wa) return buka()
  try {
    const s = await store.getSession()
    if (!s) return buka()
    await api.kirimWa(s.token, nomor, teks)
    return 'otomatis'
  } catch {
    // Browser bisa memblokir jendela baru setelah menunggu server, jadi minta ketuk ulang.
    sessionStorage.setItem(KUNCI, JSON.stringify({ ...JSON.parse(st), wa: false }))
    return 'gagal'
  }
}

/** Pesan singkat sesudah kirim WA (dipakai tombol-tombol WA). */
export function pesanHasilWa(h: 'otomatis' | 'link' | 'gagal'): string | null {
  if (h === 'otomatis') return 'Terkirim otomatis lewat WhatsApp.'
  if (h === 'gagal') return 'WA otomatis sedang tidak bisa. Ketuk tombol WA sekali lagi untuk membuka WhatsApp.'
  return null
}
