import JudulHalaman from '../components/JudulHalaman'
import { pesanHasilWa } from '../lib/notif'
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../lib/app'
import { store } from '../lib/store'
import { JENIS_INFO, TUJUAN_INFO, docTitle, type Doc, type SoEntry } from '../lib/types'
import { tanggalPanjang } from '../lib/util'
import { IconPrint, IconTrash, IconWa } from '../components/Icons'
import { openWa, openWaSelisih, selisihPenerimaan } from '../lib/wa'
import { brand } from '../lib/brand'
import { api } from '../lib/api'
import HapusDialog from '../components/HapusDialog'

type Filter = 'SEMUA' | 'MASUK' | 'KELUAR' | 'ORDER' | 'SO'

export default function Dokumen() {
  const { docQueue, soQueue, setPrint, refreshQueues, syncing, master, session, toast, syncMaster } = useApp()
  const [hapusDoc, setHapusDoc] = useState<Doc | null>(null)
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
      <JudulHalaman judul="Dokumen" lead="Semua dokumen yang kamu simpan. Ketuk untuk cetak, simpan PDF, atau kirim WA." />
      <div className="hscroll flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {(['SEMUA', 'ORDER', 'MASUK', 'SO', 'KELUAR'] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`fchip shrink-0 ${filter === f ? 'on' : ''}`}>
            {f === 'SEMUA' ? 'Semua' : f === 'SO' ? 'Berita Acara SO' : f === 'KELUAR' ? 'Barang Keluar' : JENIS_INFO[f].dok}
          </button>
        ))}
      </div>

      {shownDocs.map((d) => (
        <div key={d.id} className="card">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-brand">{docTitle(d)}</span>
              {d.jenis === 'KELUAR' && <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">{TUJUAN_INFO[d.tujuan ?? 'TRANSFER'].singkat}</span>}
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
          {d.terkirim && (
            <button onClick={() => setHapusDoc(d)} className="p-2 text-stone-400" aria-label="Hapus dari Sheet">
              <IconTrash className="w-5 h-5" />
            </button>
          )}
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
            <button onClick={() => void openWaSelisih(d, namaUsaha).then((h) => { const m = pesanHasilWa(h); if (m) toast(m) })} className="h-11 px-3 rounded-xl bg-[#25D366] text-white text-sm font-semibold flex items-center gap-1.5" aria-label="Lapor selisih WA">
              <IconWa className="w-5 h-5" /> Lapor selisih
            </button>
          )}
          {(d.jenis === 'ORDER' || (d.jenis === 'KELUAR' && d.tujuan !== 'DIPAKAI' && d.tujuan !== 'RUSAK')) && (
            <button onClick={() => void openWa(d, namaUsaha).then((h) => { const m = pesanHasilWa(h); if (m) toast(m) })} className="h-11 w-11 rounded-xl bg-[#25D366] text-white grid place-items-center" aria-label="Kirim WA">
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
      {hapusDoc && (
        <HapusDialog
          judul={`Hapus ${hapusDoc.noDok} dari Sheet?`}
          rincian={`${docTitle(hapusDoc)}, ${hapusDoc.items.length} barang. Dokumen ini sudah terkirim, jadi akan dihapus juga dari Google Sheet.`}
          onBatal={() => setHapusDoc(null)}
          onHapus={async (alasan) => {
            if (!session) return
            try {
              const r = await api.hapus(session.token, hapusDoc.jenis, [hapusDoc.id], alasan)
              await store.forgetDocs([hapusDoc.id])
              setHistory((h) => h.filter((x) => x.id !== hapusDoc.id))
              toast(`${hapusDoc.noDok} dihapus (${r.deleted} baris). Tercatat di Log_Hapus.`)
              setHapusDoc(null)
              void syncMaster()
            } catch (e) {
              toast((e as Error).message, 'err')
            }
          }}
        />
      )}
    </div>
  )
}
