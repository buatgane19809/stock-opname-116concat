import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../lib/app'
import { store } from '../lib/store'
import { JENIS_INFO, type Doc, type SoEntry } from '../lib/types'
import { tanggalPanjang } from '../lib/util'
import { IconPrint, IconTrash, IconWa } from '../components/Icons'
import { openWa, openWaSelisih, selisihPenerimaan } from '../lib/wa'
import { brand } from '../lib/brand'

type Filter = 'SEMUA' | 'MASUK' | 'KELUAR' | 'ORDER' | 'SO'

export default function Dokumen() {
  const { docQueue, soQueue, setPrint, refreshQueues, syncing, master } = useApp()
  const namaUsaha = master?.pengaturan?.Nama_Usaha || brand.name
  const [history, setHistory] = useState<Doc[]>([])
  const [soHist, setSoHist] = useState<SoEntry[]>([])
  const [filter, setFilter] = useState<Filter>('SEMUA')

  useEffect(() => {
    store.getDocHistory().then(setHistory)
    store.getSoHistory().then(setSoHist)
  }, [docQueue, soQueue, syncing])

  const docs = useMemo(
    () => [...docQueue.map((d) => ({ ...d, terkirim: false })), ...history].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [docQueue, history],
  )

  // Berita acara SO: dikelompokkan per tanggal + petugas
  const soGroups = useMemo(() => {
    const all = [...soQueue.map((e) => ({ ...e, terkirim: false })), ...soHist]
    const map = new Map<string, { tanggal: string; petugas: string; entries: SoEntry[]; pending: number }>()
    for (const e of all) {
      const k = e.timestamp.slice(0, 10) + '|' + e.petugas
      const g = map.get(k) ?? { tanggal: e.timestamp.slice(0, 10), petugas: e.petugas, entries: [], pending: 0 }
      g.entries.push(e)
      if (!e.terkirim) g.pending++
      map.set(k, g)
    }
    return [...map.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  }, [soQueue, soHist])

  const shownDocs = filter === 'SEMUA' ? docs : filter === 'SO' ? [] : docs.filter((d) => d.jenis === filter)
  const showSo = filter === 'SEMUA' || filter === 'SO'

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {(['SEMUA', 'ORDER', 'MASUK', 'SO', 'KELUAR'] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`shrink-0 px-4 h-10 rounded-full text-sm font-medium ${filter === f ? 'bg-brand text-white' : 'bg-white border border-stone-200'}`}>
            {f === 'SEMUA' ? 'Semua' : f === 'SO' ? 'Berita Acara SO' : JENIS_INFO[f].dok}
          </button>
        ))}
      </div>

      {shownDocs.map((d) => (
        <div key={d.id} className="card">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-brand">{JENIS_INFO[d.jenis].dok}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${d.terkirim ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                {d.terkirim ? 'Terkirim' : 'Belum dikirim'}
              </span>
            </div>
            <p className="font-semibold truncate">{d.noDok}</p>
            <p className="text-xs text-stone-500 truncate">
              {tanggalPanjang(d.tanggal)} • {d.items.length} barang {d.pihak && `• ${d.pihak}`}
            </p>
          </div>
          <div className="flex justify-end gap-2 mt-3">
          {!d.terkirim && (
            <button
              onClick={async () => {
                if (!confirm(`Hapus ${d.noDok}? Data belum terkirim akan hilang.`)) return
                await store.removeDoc(d.id)
                await refreshQueues()
              }}
              className="p-2 text-stone-400"
              aria-label="Hapus"
            >
              <IconTrash className="w-5 h-5" />
            </button>
          )}
          {selisihPenerimaan(d).length > 0 && (
            <button onClick={() => openWaSelisih(d, namaUsaha)} className="h-11 px-3 rounded-xl bg-[#25D366] text-white text-sm font-semibold flex items-center gap-1.5" aria-label="Lapor selisih WA">
              <IconWa className="w-5 h-5" /> Lapor selisih
            </button>
          )}
          {d.jenis === 'ORDER' && (
            <button onClick={() => openWa(d, namaUsaha)} className="h-11 w-11 rounded-xl bg-[#25D366] text-white grid place-items-center" aria-label="Kirim WA">
              <IconWa className="w-5 h-5" />
            </button>
          )}
          <button onClick={() => setPrint({ kind: 'doc', doc: d })} className="h-11 w-11 rounded-xl bg-brand-soft text-brand grid place-items-center" aria-label="Cetak">
            <IconPrint className="w-5 h-5" />
          </button>
          </div>
        </div>
      ))}

      {showSo &&
        soGroups.map((g) => (
          <div key={g.tanggal + g.petugas} className="card flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-brand">Berita Acara Stock Opname</span>
                {g.pending > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">{g.pending} belum dikirim</span>}
              </div>
              <p className="font-semibold">{tanggalPanjang(g.tanggal)}</p>
              <p className="text-xs text-stone-500">{g.petugas} • {g.entries.length} barang dihitung</p>
            </div>
            <button onClick={() => setPrint({ kind: 'so', tanggal: g.tanggal, petugas: g.petugas, entries: g.entries })} className="h-11 w-11 rounded-xl bg-brand-soft text-brand grid place-items-center" aria-label="Cetak">
              <IconPrint className="w-5 h-5" />
            </button>
          </div>
        ))}

      {shownDocs.length === 0 && (!showSo || soGroups.length === 0) && (
        <p className="text-center text-stone-400 py-10 text-sm">Belum ada dokumen. Dokumen muncul setelah kamu menyimpan transaksi atau stock opname.</p>
      )}
      <p className="text-center text-xs text-stone-400">Riwayat dokumen disimpan di HP ini. Data lengkap ada di Google Sheets.</p>
    </div>
  )
}
