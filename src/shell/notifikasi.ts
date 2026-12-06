// Notifikasi dibuat dari data yang ada di HP: perlu pesan, antrean belum dikirim, belum diopname, selisih.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../lib/app'
import { store } from '../lib/store'
import { on } from '../modul/peristiwa'
import { useJumlahAntreanModul } from '../modul/antrean'
import type { Dashboard } from '../lib/types'

export interface Notif {
  id: string
  judul: string
  isi: string
  ikon: string
  warna: string
  ke?: [string, string]
}

const KUNCI = 'notif_dibaca'
const bacaDibaca = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KUNCI) || '[]')
  } catch {
    return []
  }
}

export function useNotifikasi() {
  const { pendingCount } = useApp()
  const antreanModul = useJumlahAntreanModul()
  const [dash, setDash] = useState<Dashboard | null>(null)
  const [dibaca, setDibaca] = useState<string[]>(bacaDibaca)

  useEffect(() => {
    const muat = () => void store.getDashboard(30).then((d) => setDash(d ?? null))
    muat()
    return on('dashboard:baru', muat)
  }, [])

  const daftar = useMemo<Notif[]>(() => {
    const n: Notif[] = []
    const antre = pendingCount + antreanModul
    if (antre > 0)
      n.push({ id: `antre-${antre}`, judul: `${antre} data belum dikirim`, isi: 'Tekan "Kirim hasil" saat ada internet.', ikon: 'send', warna: '#FF9500' })
    if (dash) {
      const pesan = dash.items.filter((i) => i.restock === 'SEKARANG')
      if (pesan.length)
        n.push({
          id: `pesan-${dash.periode.sampai}-${pesan.length}`,
          judul: `${pesan.length} barang perlu dipesan`,
          isi: pesan.slice(0, 3).map((i) => i.nama).join(', ') + (pesan.length > 3 ? ', …' : ''),
          ikon: 'cart',
          warna: '#FF3B30',
          ke: ['persediaan', 'minta'],
        })
      const belum = dash.items.filter((i) => i.statusSO === 'BELUM').length
      if (belum)
        n.push({ id: `belum-${dash.periode.sampai}-${belum}`, judul: `${belum} barang belum diopname`, isi: 'Hitung fisiknya supaya stok akurat.', ikon: 'clip', warna: '#0A84FF', ke: ['persediaan', 'opname'] })
      const sel = dash.items.filter((i) => i.statusSO === 'KURANG' || i.statusSO === 'LEBIH').length
      if (sel)
        n.push({ id: `selisih-${dash.periode.sampai}-${sel}`, judul: `${sel} barang ada selisih`, isi: 'Fisik tidak sama dengan stok sistem saat opname terakhir.', ikon: 'alert', warna: '#AF52DE', ke: ['persediaan', 'dash'] })
    }
    return n
  }, [dash, pendingCount, antreanModul])

  const baru = daftar.filter((x) => !dibaca.includes(x.id)).length
  const tandaiDibaca = useCallback(() => {
    const ids = daftar.map((x) => x.id)
    setDibaca(ids)
    try {
      localStorage.setItem(KUNCI, JSON.stringify(ids))
    } catch {
      /* abaikan */
    }
  }, [daftar])

  return { daftar, baru, dibaca, tandaiDibaca }
}
