import JudulHalaman from '../components/JudulHalaman'
import { useMemo, useState } from 'react'
import { useApp } from '../lib/app'
import { api } from '../lib/api'
import { store } from '../lib/store'
import { useDashboard } from '../lib/dash'
import { JENIS_INFO, TUJUAN_INFO, type Jenis, type RiwayatDoc } from '../lib/types'
import { fmtQty, tanggalPanjang } from '../lib/util'
import HapusDialog from '../components/HapusDialog'
import { IconSync, IconTrash } from '../components/Icons'

type F = 'SEMUA' | Jenis | 'SO'
type Target = { jenis: Jenis | 'SO'; ids: string[]; judul: string; rincian: string }

const JUDUL: Record<Jenis, string> = { MASUK: 'Terima Barang', KELUAR: 'Barang Keluar', ORDER: 'Surat Permintaan' }

/** Lihat data yang sudah masuk Google Sheet, lalu hapus yang salah input. */
export default function Koreksi({ onBack }: { onBack: () => void }) {
  const { session, toast, syncMaster } = useApp()
  const { data, loading, refresh } = useDashboard(30)
  const [filter, setFilter] = useState<F>('SEMUA')
  const [cari, setCari] = useState('')
  const [target, setTarget] = useState<Target | null>(null)
  const [pilihSo, setPilihSo] = useState<Set<string>>(new Set())

  const q = cari.trim().toLowerCase()
  const docs = useMemo(
    () =>
      (data?.riwayat.docs ?? []).filter(
        (d) =>
          (filter === 'SEMUA' || filter === d.jenis) &&
          (!q || [d.noDok, d.pihak, d.petugas, ...d.items.map((x) => x.nama)].join(' ').toLowerCase().includes(q)),
      ),
    [data, filter, q],
  )
  const so = useMemo(
    () =>
      (data?.riwayat.so ?? [])
        .map((s) => ({ ...s, entri: s.entri.filter((e) => !q || `${e.nama} ${e.petugas} ${e.lokasi}`.toLowerCase().includes(q)) }))
        .filter((s) => s.entri.length),
    [data, q],
  )

  const hapus = async (alasan: string) => {
    if (!session || !target) return
    try {
      const r = await api.hapus(session.token, target.jenis, target.ids, alasan)
      if (target.jenis === 'SO') await store.forgetSo(target.ids)
      else await store.forgetDocs(target.ids)
      toast(`${r.deleted} baris dihapus dari Sheet. Tercatat di Log_Hapus.`)
      setTarget(null)
      setPilihSo(new Set())
      await refresh()
      void syncMaster()
    } catch (e) {
      toast((e as Error).message, 'err')
    }
  }

  const docLabel = (d: RiwayatDoc) => (d.jenis === 'KELUAR' && d.tujuan ? `${JUDUL.KELUAR} • ${TUJUAN_INFO[d.tujuan].singkat}` : JUDUL[d.jenis])

  return (
    <div className="space-y-4">
      <JudulHalaman
        judul="Koreksi Data"
        lead="Salah ketik? Hapus datanya di sini, lalu isi ulang yang benar."
        kanan={
          <>
            <button onClick={onBack} className="btn">Ke Dokumen</button>
            <button onClick={refresh} className="btn" aria-label="Muat ulang">
              <IconSync className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />
      <p className="text-sm text-stone-500">
        Data di bawah ini sudah masuk Google Sheet (30 hari terakhir). Kalau ada yang salah input, hapus lalu input ulang yang benar. Data yang <b>belum terkirim</b> dihapus dari menu Dokumen.
      </p>

      <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari no. dokumen, barang, petugas…" className="field" />
      <div className="hscroll flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {(['SEMUA', 'MASUK', 'KELUAR', 'ORDER', 'SO'] as F[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`fchip shrink-0 ${filter === f ? 'on' : ''}`}>
            {f === 'SEMUA' ? 'Semua' : f === 'SO' ? 'Stock Opname' : JUDUL[f]}
          </button>
        ))}
      </div>

      {!data && <p className="text-center text-stone-400 py-10 text-sm">{loading ? 'Mengambil data dari Sheet…' : 'Butuh internet untuk melihat data di Sheet.'}</p>}

      {filter !== 'SO' &&
        docs.map((d) => (
          <div key={d.jenis + d.id} className="card">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-brand">{docLabel(d)}</p>
                <p className="font-semibold truncate">{d.noDok || d.id}</p>
                <p className="text-xs text-stone-500 truncate">
                  {d.tanggal ? tanggalPanjang(d.tanggal) : '-'} • {d.petugas} {d.pihak && `• ${d.pihak}`}
                </p>
              </div>
              <button
                onClick={() =>
                  setTarget({
                    jenis: d.jenis,
                    ids: [d.id],
                    judul: `Hapus ${d.noDok || 'dokumen ini'}?`,
                    rincian: `${JENIS_INFO[d.jenis].label}, ${d.items.length} barang. Semua barisnya di Sheet ikut terhapus.`,
                  })
                }
                className="h-11 px-3 rounded-xl bg-rose-50 text-rose-700 text-sm font-semibold flex items-center gap-1.5"
              >
                <IconTrash className="w-5 h-5" /> Hapus
              </button>
            </div>
            <ul className="mt-2 text-sm text-stone-600 space-y-0.5">
              {d.items.slice(0, 6).map((x, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span className="truncate">{x.nama}</span>
                  <span className="shrink-0 tabular-nums">{fmtQty(x.qty)} {x.satuan}</span>
                </li>
              ))}
              {d.items.length > 6 && <li className="text-xs text-stone-400">+{d.items.length - 6} barang lain</li>}
            </ul>
          </div>
        ))}

      {(filter === 'SEMUA' || filter === 'SO') &&
        so.map((s) => {
          const ids = s.entri.map((e) => e.id).filter(Boolean)
          const dipilih = ids.filter((id) => pilihSo.has(id))
          return (
            <div key={s.tanggal} className="card">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <p className="text-xs font-semibold text-brand">Stock Opname</p>
                  <p className="font-semibold">{tanggalPanjang(s.tanggal)}</p>
                  <p className="text-xs text-stone-500">{s.entri.length} hitungan • centang yang salah</p>
                </div>
                <button
                  disabled={!dipilih.length}
                  onClick={() =>
                    setTarget({
                      jenis: 'SO',
                      ids: dipilih,
                      judul: `Hapus ${dipilih.length} hitungan opname?`,
                      rincian: `Tanggal ${tanggalPanjang(s.tanggal)}. Setelah dihapus, hitung ulang barangnya di menu Opname.`,
                    })
                  }
                  className="h-11 px-3 rounded-xl bg-rose-50 text-rose-700 text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <IconTrash className="w-5 h-5" /> Hapus {dipilih.length || ''}
                </button>
              </div>
              <ul className="mt-2 divide-y divide-stone-100">
                {s.entri.map((e, i) => (
                  <li key={e.id || i}>
                    <label className="flex items-center gap-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        disabled={!e.id}
                        checked={pilihSo.has(e.id)}
                        onChange={(ev) =>
                          setPilihSo((p) => {
                            const n = new Set(p)
                            if (ev.target.checked) n.add(e.id)
                            else n.delete(e.id)
                            return n
                          })
                        }
                        className="w-5 h-5 accent-rose-600"
                      />
                      <span className="flex-1 min-w-0">
                        <span className="block truncate">{e.nama}</span>
                        <span className="block text-xs text-stone-400 truncate">{e.petugas}{e.lokasi && ` • ${e.lokasi}`}</span>
                      </span>
                      <span className="tabular-nums font-semibold">{fmtQty(e.qty)} {e.satuan}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}

      {data && docs.length === 0 && so.length === 0 && <p className="text-center text-stone-400 py-10 text-sm">Tidak ada data yang cocok.</p>}

      {target && <HapusDialog judul={target.judul} rincian={target.rincian} onBatal={() => setTarget(null)} onHapus={hapus} />}
    </div>
  )
}
