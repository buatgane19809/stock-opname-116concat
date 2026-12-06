// Router kecil berbasis alamat (#modul/halaman). Tanpa library.
import { useSyncExternalStore } from 'react'

export interface Rute {
  modul: string // 'portal' = halaman depan
  halaman: string
}

function baca(): Rute {
  const [m, h] = decodeURIComponent(location.hash.slice(1)).split('/')
  return { modul: m || 'portal', halaman: h || '' }
}

let saatIni = baca()
const pendengar = new Set<() => void>()
addEventListener('hashchange', () => {
  saatIni = baca()
  pendengar.forEach((f) => f())
})

export function pergi(modul: string, halaman = '') {
  const h = modul === 'portal' ? '#portal' : `#${modul}${halaman ? '/' + halaman : ''}`
  if (location.hash !== h) location.hash = h
}

export function useRute(): Rute {
  return useSyncExternalStore(
    (cb) => {
      pendengar.add(cb)
      return () => pendengar.delete(cb)
    },
    () => saatIni,
  )
}
