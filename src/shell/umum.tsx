import { createPortal } from 'react-dom'
// Komponen kecil yang dipakai bersama di kerangka portal.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { brand, inisial, langgananBrand, versi } from '../lib/brand'
import { gantiTema } from '../lib/tema'
import { Ikon } from '../modul/ikon'

/** Render ulang saat brand berubah. */
export function useBrand() {
  useSyncExternalStore(langgananBrand, versi)
  return brand
}

export function Logo({ besar = false }: { besar?: boolean }) {
  const b = useBrand()
  const punyaLogo = b.logo?.startsWith('data:image/')
  return (
    <span className={`blogo ${besar ? 'logo-up' : ''}`}>{punyaLogo ? <img src={b.logo} alt="" /> : inisial(b.name)}</span>
  )
}

export function TombolTema() {
  return (
    <button
      className="ibtn theme-btn"
      title="Gelap / terang"
      aria-label="Ganti mode gelap / terang"
      onClick={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
        gantiTema(r.left + r.width / 2, r.top + r.height / 2)
      }}
    >
      <Ikon n="moon" className="moon" />
      <Ikon n="sun" className="sun" />
    </button>
  )
}

/** Tutup dengan animasi: tetap dirender sampai animasi keluar selesai. */
export function useTutupAnimasi(buka: boolean, ms = 240) {
  const [tampil, setTampil] = useState(buka)
  const [tutup, setTutup] = useState(false)
  useEffect(() => {
    if (buka) {
      setTampil(true)
      setTutup(false)
      return
    }
    if (!tampil) return
    setTutup(true)
    const t = setTimeout(() => {
      setTampil(false)
      setTutup(false)
    }, ms)
    return () => clearTimeout(t)
  }, [buka, ms, tampil])
  return { tampil, tutup }
}

/** Lembar dari bawah (bottom sheet) dengan animasi buka & tutup. */
export function Lembar({ buka, onTutup, judul, children }: { buka: boolean; onTutup: () => void; judul?: string; children: ReactNode }) {
  const { tampil, tutup } = useTutupAnimasi(buka)
  useEffect(() => {
    if (!buka) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onTutup()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [buka, onTutup])
  if (!tampil) return null
  // Dipasang langsung di <body> supaya tidak terjebak di dalam halaman yang sedang beranimasi
  // (transform membuat position:fixed ikut halaman, dan tab bar bisa menutupi lembar).
  return createPortal(
    <div className={`sheet-bg show ${tutup ? 'tutup' : ''}`} onClick={onTutup} role="dialog" aria-modal>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {judul && <h3 className="ttl" style={{ fontSize: 20, marginBottom: 14 }}>{judul}</h3>}
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Panel dropdown (notifikasi / profil): solid, tutup saat klik di luar. */
export function Panel({ buka, onTutup, children, label }: { buka: boolean; onTutup: () => void; children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!buka) return
    const klik = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (ref.current && !ref.current.contains(t) && !t.closest('[data-panel-tombol]')) onTutup()
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onTutup()
    document.addEventListener('pointerdown', klik)
    addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', klik)
      removeEventListener('keydown', esc)
    }
  }, [buka, onTutup])
  if (!buka) return null
  return (
    <div ref={ref} className="pop glass show" role="dialog" aria-label={label}>
      {children}
    </div>
  )
}

/** Tahan animasi 2 frame setelah pindah halaman supaya tidak patah. */
export function useTahanAnimasi(kunci: string) {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('tahan')
    let a = 0
    const b = requestAnimationFrame(() => {
      a = requestAnimationFrame(() => root.classList.remove('tahan'))
    })
    return () => {
      cancelAnimationFrame(b)
      cancelAnimationFrame(a)
      root.classList.remove('tahan')
    }
  }, [kunci])
}
