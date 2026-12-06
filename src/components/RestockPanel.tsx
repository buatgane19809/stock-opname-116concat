import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../lib/app'
import { api } from '../lib/api'
import { store } from '../lib/store'
import type { DocItem, Item, Restock, RestockData } from '../lib/types'
import { fmtQty, pecahSatuan, tanggalPanjang } from '../lib/util'
import { IconSync } from './Icons'

const STATUS: Record<Restock['status'], { label: string; cls: string }> = {
  SEKARANG: { label: 'Pesan sekarang', cls: 'bg-rose-100 text-rose-700' },
  SEGERA: { label: 'Segera', cls: 'bg-amber-100 text-amber-700' },
  AMAN: { label: 'Aman', cls: 'bg-emerald-100 text-emerald-700' },
  KURANG_DATA: { label: 'Data kurang', cls: 'bg-stone-100 text-stone-500' },
}

/** Saran jumlah pesan dibulatkan ke satuan besar (mis. 3500 gr -> 2 botol kalau 1 botol = 2000 gr). */
function saranUnit(r: Restock, it?: Item): DocItem {
  const besar = (it?.konversi ?? []).filter((k) => k.isi > 1).sort((a, b) => b.isi - a.isi)[0]
  if (besar) {
    const n = Math.max(1, Math.ceil(r.saranQty / besar.isi - 1e-9))
    return { sku: r.sku, nama: r.nama, satuan: r.satuan, qty: +(n * besar.isi).toFixed(3), unit: { satuan: besar.satuan, isi: besar.isi, qty: n }, catatan: '' }
  }
  return { sku: r.sku, nama: r.nama, satuan: r.satuan, qty: Math.max(1, Math.ceil(r.saranQty)), catatan: '' }
}

export default function RestockPanel({ onAdd }: { onAdd: (items: DocItem[]) => void }) {
  const { accessKey, master, toast } = useApp()
  const [data, setData] = useState<RestockData | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [semua, setSemua] = useState(false)
  const [pilih, setPilih] = useState<Set<string>>(new Set())

  const byKey = useMemo(() => {
    const m = new Map<string, Item>()
    for (const it of master?.items ?? []) m.set(it.sku || it.nama, it)
    return m
  }, [master])
  const k = (r: Restock) => r.sku || r.nama

  const pilihDefault = (d: RestockData) =>
    setPilih(new Set(d.items.filter((r) => r.status === 'SEKARANG' || r.status === 'SEGERA').map(k)))

  useEffect(() => {
    store.getRestock().then((d) => {
      if (d) {
        setData(d)
        pilihDefault(d)
      }
    })
  }, [])

  const cek = async () => {
    if (!accessKey) return
    setBusy(true)
    try {
      const r = await api.restock(accessKey)
      const d: RestockData = { ...r, fetchedAt: new Date().toISOString() }
      await store.setRestock(d)
      setData(d)
      pilihDefault(d)
      setOpen(true)
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }

  const perlu = data?.items.filter((r) => r.status === 'SEKARANG' || r.status === 'SEGERA') ?? []
  const shown = (data?.items ?? []).filter((r) => semua || r.status === 'SEKARANG' || r.status === 'SEGERA')

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">Saran restock</h3>
          <p className="text-xs text-stone-500">
            {data
              ? perlu.length
                ? `${perlu.length} barang perlu segera dipesan`
                : 'Semua stok masih aman'
              : 'Hitung otomatis dari hasil Opname & barang masuk'}
            {data && ` • dicek ${new Date(data.fetchedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
          </p>
        </div>
        <button onClick={cek} disabled={busy} className="btn-ghost h-10 px-3 text-sm flex items-center gap-1.5 shrink-0">
          <IconSync className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> {data ? 'Cek ulang' : 'Cek'}
        </button>
      </div>

      {data && (
        <button onClick={() => setOpen(!open)} className="text-sm text-brand font-medium">
          {open ? 'Sembunyikan daftar' : `Lihat daftar (${perlu.length})`}
        </button>
      )}

      {data && open && (
        <>
          <ul className="divide-y divide-stone-100 -mx-1">
            {shown.length === 0 && <li className="py-4 text-center text-sm text-stone-400">Tidak ada yang perlu dipesan 👍</li>}
            {shown.map((r) => {
              const it = byKey.get(k(r))
              const s = saranUnit(r, it)
              const on = pilih.has(k(r))
              return (
                <li key={k(r)} className="py-2.5 px-1">
                  <label className="flex gap-3 items-start">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={r.saranQty <= 0}
                      onChange={() => setPilih((p) => {
                        const n = new Set(p)
                        if (n.has(k(r))) n.delete(k(r))
                        else n.add(k(r))
                        return n
                      })}
                      className="mt-1 w-5 h-5 accent-[var(--brand)]"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="font-medium truncate">{r.nama}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                      </span>
                      <span className="block text-xs text-stone-500">
                        Sisa ±{r.stok === null ? '-' : pecahSatuan(Math.max(0, Math.round(r.stok * 100) / 100), r.satuan, it?.konversi)}
                        {r.pakaiPerHari !== null && ` • pakai ±${fmtQty(+r.pakaiPerHari.toFixed(2))} ${r.satuan}/hari`}
                        {r.habisDalam !== null && ` • habis ±${Math.max(0, Math.floor(r.habisDalam))} hari lagi`}
                      </span>
                      <span className="block text-xs text-stone-500">
                        {r.tanggalPesan && (
                          <>
                            Pesan:{' '}
                            <b className="text-stone-700">{r.pesanDalam !== null && r.pesanDalam <= 0 ? 'hari ini' : tanggalPanjang(r.tanggalPesan)}</b>
                            {' • '}
                          </>
                        )}
                        {r.saranQty > 0 ? (
                          <>
                            Saran: <b className="text-stone-700">{s.unit ? `${s.unit.qty} ${s.unit.satuan}` : `${fmtQty(s.qty)} ${r.satuan}`}</b>
                          </>
                        ) : (
                          r.dasar
                        )}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <div className="flex items-center justify-between">
            <button onClick={() => setSemua(!semua)} className="text-xs text-stone-500 underline">
              {semua ? 'Hanya yang perlu dipesan' : `Tampilkan semua (${data.items.length})`}
            </button>
            <span className="text-xs text-stone-400">
              Waktu kirim {data.leadTime} hari • stok untuk {data.hariStok} hari
            </span>
          </div>
          <button
            disabled={pilih.size === 0}
            onClick={() => {
              const list = data.items.filter((r) => pilih.has(k(r)) && r.saranQty > 0).map((r) => saranUnit(r, byKey.get(k(r))))
              onAdd(list)
              setOpen(false)
            }}
            className="btn-primary w-full disabled:opacity-40"
          >
            Masukkan {pilih.size} barang ke Surat Permintaan
          </button>
        </>
      )}
    </section>
  )
}
