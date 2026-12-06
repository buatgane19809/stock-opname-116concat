import JudulHalaman from '../components/JudulHalaman'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { store } from '../lib/store'
import type { Item, SoEntry } from '../lib/types'
import { fmtQty, nowStamp, pecahSatuan, today, uid, vibrate } from '../lib/util'
import ItemPicker, { type PickerHandle } from '../components/ItemPicker'
import JumlahInput, { type Jumlah } from '../components/JumlahInput'
import { IconTrash } from '../components/Icons'

const keyOf = (x: { sku: string; nama: string }) => (x.sku ? 's:' + x.sku.toLowerCase() : 'n:' + x.nama.toLowerCase())
type Filter = 'BELUM' | 'SUDAH' | 'SEMUA'

export default function Opname() {
  const { session, soQueue, refreshQueues, toast, master } = useApp()
  const [item, setItem] = useState<Item | null>(null)
  const [jml, setJml] = useState<Jumlah>({ base: null })
  const [fromList, setFromList] = useState(false)
  const [history, setHistory] = useState<SoEntry[]>([])
  const [filter, setFilter] = useState<Filter>('BELUM')
  const [kat, setKat] = useState('')
  const cardRef = useRef<HTMLElement>(null)
  const [lokasi, setLokasi] = useState('')
  const [catatan, setCatatan] = useState('')
  const [autoCam, setAutoCam] = useState(false)
  const [viaCam, setViaCam] = useState(false)
  const picker = useRef<PickerHandle>(null)
  const qtyRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    store.getLokasi().then((v) => setLokasi((cur) => cur || v))
    store.getAutoCam().then(setAutoCam)
  }, [])

  // Riwayat yang sudah terkirim hari ini tetap dihitung sebagai "sudah dihitung"
  useEffect(() => {
    store.getSoHistory().then(setHistory)
  }, [soQueue])

  const items = useMemo(() => master?.items ?? [], [master])
  const counted = useMemo(() => {
    const t = today()
    const m = new Map<string, number>()
    for (const e of [...soQueue, ...history]) {
      if (!e.timestamp.startsWith(t)) continue
      const k = keyOf(e)
      m.set(k, +((m.get(k) ?? 0) + e.qty).toFixed(3))
    }
    return m
  }, [soQueue, history])
  const doneCount = items.filter((it) => counted.has(keyOf(it))).length
  const kategoriList = useMemo(() => [...new Set(items.map((i) => i.kategori).filter(Boolean) as string[])].sort(), [items])
  const list = useMemo(
    () =>
      items
        .filter((it) => !kat || it.kategori === kat)
        .filter((it) => (filter === 'SEMUA' ? true : filter === 'SUDAH' ? counted.has(keyOf(it)) : !counted.has(keyOf(it))))
        .sort((a, b) => (a.kategori || '').localeCompare(b.kategori || '') || a.nama.localeCompare(b.nama)),
    [items, kat, filter, counted],
  )

  const onPick = useCallback((it: Item, cam: boolean) => {
    setItem(it)
    setJml({ base: null })
    setCatatan('')
    setViaCam(cam)
    setFromList(false)
    setTimeout(() => qtyRef.current?.focus(), 50)
  }, [])

  const pickFromList = (it: Item) => {
    onPick(it, false)
    setFromList(true)
    setTimeout(() => cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const save = async () => {
    if (!item || !session) return
    const n = jml.base
    if (n === null) {
      toast('Isi jumlah fisik dulu.', 'err')
      qtyRef.current?.focus()
      return
    }
    await store.addSo({
      id: uid(),
      timestamp: nowStamp(),
      petugas: session.nama,
      sku: item.sku,
      nama: item.nama,
      satuan: item.satuan,
      qty: n,
      lokasi: lokasi.trim(),
      stokSistem: item.stok,
      catatan: catatan.trim(),
      rincian: jml.rincian,
    })
    await store.setLokasi(lokasi.trim())
    await refreshQueues()
    vibrate()
    toast(`${item.nama}: ${jml.rincian ?? fmtQty(n) + ' ' + item.satuan} masuk antrean`)
    if (fromList) {
      // lanjut ke barang berikutnya yang belum dihitung
      const k = keyOf(item)
      const idx = list.findIndex((x) => keyOf(x) === k)
      const next = [...list.slice(idx + 1), ...list.slice(0, Math.max(0, idx))].find((x) => keyOf(x) !== k && !counted.has(keyOf(x)))
      if (next) return pickFromList(next)
    }
    setItem(null)
    setJml({ base: null })
    if (autoCam && viaCam) setTimeout(() => picker.current?.openCamera(), 150)
    else setTimeout(() => picker.current?.focus(), 50)
  }

  const n = jml.base
  const selisih = item && item.stok !== null && n !== null ? +(n - item.stok).toFixed(3) : null
  const mine = [...soQueue].reverse()

  return (
    <div className="space-y-4">
      <JudulHalaman judul="Stock Opname" lead="Pindai atau pilih barang, lalu tulis jumlah yang benar-benar ada di rak." />
      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-lg">Mulai hitung</h2>
          <label className="flex items-center gap-2 text-xs text-stone-500">
            <input
              type="checkbox"
              checked={autoCam}
              onChange={(e) => {
                setAutoCam(e.target.checked)
                void store.setAutoCam(e.target.checked)
              }}
              className="accent-[var(--brand)] w-4 h-4"
            />
            Kamera lanjut otomatis
          </label>
        </div>
        <div>
          <label className="lbl">Lokasi rak</label>
          <input value={lokasi} onChange={(e) => setLokasi(e.target.value)} placeholder="Contoh: Rak A1 / Kulkas" className="field" />
        </div>
        <ItemPicker ref={picker} onPick={onPick} />
      </section>

      {item && (
        <section ref={cardRef} key={item.sku + item.nama} className="scroll-mt-24 card space-y-4 ring-2 ring-brand/30 animate-[pop_.15s_ease-out]">
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold text-lg leading-tight">{item.nama}</p>
              <p className="text-xs text-stone-400">{item.sku || 'Tanpa SKU'}{item.baru && ' • barang baru'}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-stone-400">Stok sistem</p>
              <p className="font-semibold">{fmtQty(item.stok)} <span className="text-xs font-normal">{item.satuan}</span></p>
              {counted.has(keyOf(item)) && <p className="text-xs text-emerald-600">sudah dihitung {fmtQty(counted.get(keyOf(item)))}</p>}
            </div>
          </div>
          <div>
            <label className="lbl">Jumlah fisik (hasil hitung)</label>
            <JumlahInput ref={qtyRef} item={item} mode="campur" onChange={setJml} onEnter={save} />
            {selisih !== null && (
              <p className={`mt-2 text-sm font-medium ${selisih === 0 ? 'text-emerald-600' : selisih < 0 ? 'text-rose-600' : 'text-amber-600'}`}>
                {selisih === 0 ? '✓ Sesuai stok sistem' : selisih < 0 ? `Kurang ${fmtQty(-selisih)} dari sistem` : `Lebih ${fmtQty(selisih)} dari sistem`}
              </p>
            )}
          </div>
          <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan (opsional): rusak, expired…" className="field" />
          <div className="flex gap-2">
            <button onClick={() => setItem(null)} className="btn-ghost flex-1">Batal</button>
            <button onClick={save} className="btn-primary flex-[2]">{fromList ? 'Simpan & lanjut' : 'Simpan ke antrean'}</button>
          </div>
        </section>
      )}

      {items.length > 0 && (
        <section className="card space-y-3">
          <div className="flex justify-between items-baseline">
            <h3 className="font-semibold">Daftar hitung hari ini</h3>
            <span className="text-sm text-stone-500">
              <b className="text-stone-800">{doneCount}</b> / {items.length} sudah
            </span>
          </div>
          <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(doneCount / items.length) * 100}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-lg text-sm">
            {(
              [
                ['BELUM', `Belum (${items.length - doneCount})`],
                ['SUDAH', `Sudah (${doneCount})`],
                ['SEMUA', 'Semua'],
              ] as [Filter, string][]
            ).map(([f, l]) => (
              <button key={f} onClick={() => setFilter(f)} className={`h-9 rounded-xl ${filter === f ? 'bg-card shadow-sm font-semibold' : 'text-stone-500'}`}>
                {l}
              </button>
            ))}
          </div>
          {kategoriList.length > 1 && (
            <div className="hscroll flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
              {['', ...kategoriList].map((k) => (
                <button
                  key={k || '__all'}
                  onClick={() => setKat(k)}
                  className={`fchip shrink-0 ${kat === k ? 'on' : ''}`}
                >
                  {k || 'Semua kategori'}
                </button>
              ))}
            </div>
          )}
          {list.length === 0 ? (
            <p className="text-sm text-stone-400 py-4 text-center">{filter === 'BELUM' ? '🎉 Semua barang sudah dihitung.' : 'Tidak ada barang.'}</p>
          ) : (
            <ul className="divide-y divide-stone-100 -mx-1">
              {list.map((it) => {
                const c = counted.get(keyOf(it))
                const s = c !== undefined && it.stok !== null ? +(c - it.stok).toFixed(3) : null
                const aktif = item && keyOf(item) === keyOf(it)
                return (
                  <li key={keyOf(it)}>
                    <button onClick={() => pickFromList(it)} className={`w-full text-left px-2 py-2.5 flex items-center gap-3 rounded-xl ${aktif ? 'bg-brand/10' : 'active:bg-stone-50'}`}>
                      <span className={`w-6 h-6 rounded-full grid place-items-center text-xs shrink-0 ${c !== undefined ? 'bg-emerald-500 text-white' : 'border-2 border-stone-300'}`}>
                        {c !== undefined && '✓'}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="font-medium block truncate">{it.nama}</span>
                        <span className="text-xs text-stone-400 block truncate">
                          {[it.sku, it.kategori].filter(Boolean).join(' · ')} · sistem {fmtQty(it.stok)} {it.satuan}
                        </span>
                      </span>
                      {c !== undefined ? (
                        <span className="text-right shrink-0">
                          <span className="font-semibold block text-sm">{pecahSatuan(c, it.satuan, it.konversi)}</span>
                          {s !== null && s !== 0 && <span className={`text-xs ${s < 0 ? 'text-rose-600' : 'text-amber-600'}`}>{s > 0 ? '+' : ''}{fmtQty(s)}</span>}
                        </span>
                      ) : (
                        <span className="text-xs text-brand font-medium shrink-0">Hitung ›</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <section className="card">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-semibold">Antrean belum terkirim</h3>
          <span className="text-sm text-stone-500">{mine.length} item</span>
        </div>
        {mine.length === 0 ? (
          <p className="text-sm text-stone-400 py-4 text-center">Belum ada. Scan barang untuk mulai menghitung.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {mine.map((e) => {
              const s = e.stokSistem !== null ? e.qty - e.stokSistem : null
              return (
                <li key={e.id} className="py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{e.nama}</p>
                    <p className="text-xs text-stone-400 truncate">
                      {e.lokasi || '—'} • {e.timestamp.slice(11, 16)} {e.catatan && `• ${e.catatan}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{fmtQty(e.qty)} <span className="text-xs font-normal">{e.satuan}</span></p>
                    {e.rincian && <p className="text-[11px] text-stone-400">{e.rincian}</p>}
                    {s !== null && s !== 0 && <p className={`text-xs ${s < 0 ? 'text-rose-600' : 'text-amber-600'}`}>{s > 0 ? '+' : ''}{fmtQty(s)}</p>}
                  </div>
                  <button
                    onClick={async () => {
                      if (!confirm(`Hapus ${e.nama} dari antrean?`)) return
                      await store.removeSo(e.id)
                      await refreshQueues()
                    }}
                    className="p-2 text-stone-400 active:text-rose-600"
                    aria-label="Hapus"
                  >
                    <IconTrash className="w-5 h-5" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
