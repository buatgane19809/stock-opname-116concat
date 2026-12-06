// Mode gelap / terang. Disimpan di HP; bawaan mengikuti pengaturan HP.
import { emit } from '../modul/peristiwa'

const KUNCI = 'tema_gelap'

export function gelapAktif(): boolean {
  return document.documentElement.classList.contains('dark')
}

function terapkan(gelap: boolean) {
  document.documentElement.classList.toggle('dark', gelap)
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', gelap ? 'dark' : 'light')
}

/** Dipanggil sekali saat aplikasi dibuka. */
export function muatTema() {
  let simpan: string | null = null
  try {
    simpan = localStorage.getItem(KUNCI)
  } catch {
    /* abaikan */
  }
  terapkan(simpan === null ? matchMedia('(prefers-color-scheme: dark)').matches : simpan === '1')
}

type DokumenVT = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }

/** Ganti tema dengan efek lingkaran dari titik ketuk (View Transitions API), cadangannya memudar. */
export function gantiTema(x = innerWidth / 2, y = 0) {
  const gelap = !gelapAktif()
  try {
    localStorage.setItem(KUNCI, gelap ? '1' : '0')
  } catch {
    /* abaikan */
  }
  const doc = document as DokumenVT
  const kurangiGerak = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || kurangiGerak) {
    const root = document.documentElement
    root.classList.add('theming')
    terapkan(gelap)
    setTimeout(() => root.classList.remove('theming'), 520)
    emit('tema:ganti', { gelap })
    return
  }
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const t = doc.startViewTransition(() => terapkan(gelap))
  t.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 550, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => {})
  emit('tema:ganti', { gelap })
}
