import JudulHalaman from '../components/JudulHalaman'
import { pesanHasilWa } from '../lib/notif'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { store } from '../lib/store'
import { JENIS_INFO, TUJUAN_INFO, docTitle, type Doc, type DocItem, type Draft, type Item, type Jenis, type Tujuan } from '../lib/types'
import { docNumber, fmtQty, nowStamp, today, uid, vibrate } from '../lib/util'
import ItemPicker, { type PickerHandle } from '../components/ItemPicker'
import JumlahInput, { type Jumlah } from '../components/JumlahInput'
import RestockPanel from '../components/RestockPanel'
import { IconPrint, IconTrash, IconWa } from '../components/Icons'
import { openWa, openWaSelisih, selisihPenerimaan } from '../lib/wa'
import { brand } from '../lib/brand'

const emptyDraft = (jenis?: Jenis, tujuan?: Tujuan): Draft => ({ tanggal: today(), pihak: '', keterangan: '', items: [], tujuan: jenis === 'KELUAR' ? (tujuan ?? 'DIPAKAI') : undefined })

const ACCENT: Record<Jenis, string> = {
  MASUK: 'bg-emerald-600',
  KELUAR: 'bg-rose-600',
  ORDER: 'bg-amber-600',
}

/** Satu halaman untuk Barang Masuk, Barang Keluar (Surat Jalan) & Order Gudang (Surat Permintaan). */
export default function Transaksi({ jenis }: { jenis: Jenis }) {
  const info = JENIS_INFO[jenis]
  const { session, refreshQueues, toast, setPrint, master, docQueue } = useApp()
  const namaUsaha = master?.pengaturan?.Nama_Usaha || brand.name
  const suppliers = master?.supplier ?? []
  const [orders, setOrders] = useState<Doc[]>([])
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(jenis))
  const [loaded, setLoaded] = useState(false)
  const [item, setItem] = useState<Item | null>(null)
  const [jml, setJml] = useState<Jumlah>({ base: null })
  const [catatan, setCatatan] = useState('')
  const [lastDoc, setLastDoc] = useState<Doc | null>(null)
  const picker = useRef<PickerHandle>(null)
  const qtyRef = useRef<HTMLInputElement>(null)

  // Draft tersimpan di HP per jenis
  useEffect(() => {
    setLoaded(false)
    setItem(null)
    setLastDoc(null)
    store.getDraft(jenis).then((d) => {
      setDraft(d ? (jenis === 'KELUAR' && !d.tujuan ? { ...d, tujuan: 'DIPAKAI' } : d) : emptyDraft(jenis))
      setLoaded(true)
    })
  }, [jenis])

  useEffect(() => {
    if (loaded) void store.setDraft(jenis, draft)
  }, [draft, jenis, loaded])

  // Untuk Terima Barang: daftar Surat Permintaan terakhir yang bisa dijadikan acuan
  useEffect(() => {
    if (jenis !== 'MASUK') return
    store.getDocHistory().then((h) =>
      setOrders(
        [...docQueue, ...h]
          .filter((d) => d.jenis === 'ORDER')
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          .slice(0, 20),
      ),
    )
  }, [jenis, docQueue])

  const fromOrder = (id: string) => {
    const o = orders.find((d) => d.id === id)
    if (!o) return
    if (draft.items.length && !confirm('Ganti daftar barang dengan isi Surat Permintaan ini?')) return
    setDraft({
      ...draft,
      pihak: o.pihak,
      pihakWa: o.pihakWa,
      refNo: o.noDok,
      keterangan: `Penerimaan dari ${o.noDok}`,
      items: o.items.map((x) => ({ ...x, catatan: '', qtyPesan: x.qty })),
    })
    toast('Barang diisi dari Surat Permintaan. Ubah jumlahnya sesuai yang benar-benar datang (0 kalau tidak datang).', 'info')
  }

  const setPihak = (v: string) => {
    const s = suppliers.find((x) => x.nama.toLowerCase() === v.trim().toLowerCase())
    setDraft((d) => ({ ...d, pihak: v, pihakWa: s ? s.wa : d.pihakWa }))
  }

  const onPick = useCallback((it: Item) => {
    setItem(it)
    setJml({ base: null })
    setCatatan('')
    setTimeout(() => qtyRef.current?.focus(), 50)
  }, [])

  const addItems = (add: DocItem[]) => {
    setDraft((d) => {
      const items = [...d.items]
      for (const a of add) {
        const idx = items.findIndex((x) => x.nama === a.nama && x.sku === a.sku)
        if (idx >= 0) {
          const ex = items[idx]
          const sameUnit = ex.unit && a.unit && ex.unit.satuan === a.unit.satuan
          items[idx] = {
            ...ex,
            qty: +(ex.qty + a.qty).toFixed(3),
            unit: sameUnit ? { ...ex.unit!, qty: +(ex.unit!.qty + a.unit!.qty).toFixed(3) } : undefined,
            catatan: [ex.catatan, a.catatan].filter(Boolean).join('; '),
          }
        } else items.push(a)
      }
      return { ...d, items }
    })
  }

  const addItem = () => {
    if (!item) return
    const n = jml.base
    if (n === null || n <= 0) {
      toast('Isi jumlah yang benar.', 'err')
      return
    }
    addItems([{ sku: item.sku, nama: item.nama, satuan: item.satuan, qty: n, unit: jml.unit, catatan: catatan.trim(), stok: item.stok }])
    vibrate()
    setItem(null)
    setTimeout(() => picker.current?.focus(), 50)
  }

  const saveDoc = async () => {
    if (!session) return
    if (!draft.items.length) return toast('Tambahkan minimal 1 barang.', 'err')
    if (!draft.tanggal) return toast('Isi tanggal dulu.', 'err')
    const doc: Doc = {
      id: uid(),
      jenis,
      noDok: docNumber(jenis === 'KELUAR' ? TUJUAN_INFO[draft.tujuan ?? 'DIPAKAI'].prefix : info.prefix),
      tanggal: draft.tanggal,
      timestamp: nowStamp(),
      petugas: session.nama,
      pihak: draft.pihak.trim(),
      pihakWa: draft.pihakWa?.trim() || undefined,
      refNo: draft.refNo,
      tujuan: jenis === 'KELUAR' ? (draft.tujuan ?? 'DIPAKAI') : undefined,
      keterangan: draft.keterangan.trim(),
      // catatan otomatis kalau jumlah datang beda dengan pesanan (ikut tercatat di Sheets)
      items: draft.items.map((x) => {
        if (!draft.refNo) return x
        const note =
          x.qtyPesan === undefined ? 'tidak ada di pesanan' : x.qty !== x.qtyPesan ? `dipesan ${fmtQty(x.qtyPesan)}` : ''
        return note ? { ...x, catatan: [x.catatan, note].filter(Boolean).join('; ') } : x
      }),
    }
    await store.addDoc(doc)
    await store.clearDraft(jenis)
    await refreshQueues()
    setDraft(emptyDraft(jenis, draft.tujuan))
    setLastDoc(doc)
    toast(`${docTitle(doc)} ${doc.noDok} disimpan. Tekan Kirim saat ada sinyal.`)
  }

  const total = draft.items.reduce((s, x) => s + x.qty, 0)
  const tInfo = jenis === 'KELUAR' ? TUJUAN_INFO[draft.tujuan ?? 'DIPAKAI'] : null
  const judulDok = docTitle({ jenis, tujuan: draft.tujuan })
  const pakaiWa = jenis === 'ORDER' || (jenis === 'KELUAR' && (draft.tujuan === 'RETUR' || draft.tujuan === 'TRANSFER' || draft.tujuan === 'DIJUAL'))
  if (!loaded) return null

  return (
    <div className="space-y-4">
      <JudulHalaman judul={info.label} lead={<>Hasilnya bisa dicetak atau disimpan PDF sebagai <b>{judulDok}</b>.</>} />

      {lastDoc && (
        <div className="card bg-emerald-50 border-emerald-200 space-y-3">
          <div className="text-sm">
            <p className="font-semibold text-emerald-800">{lastDoc.noDok} tersimpan</p>
            <p className="text-emerald-700">{lastDoc.items.length} barang • menunggu dikirim</p>
            {selisihPenerimaan(lastDoc).length > 0 && (
              <p className="text-rose-600 font-medium">{selisihPenerimaan(lastDoc).length} barang tidak sesuai pesanan</p>
            )}
          </div>
          <div className="flex gap-2 [&>button]:flex-1 [&>button]:justify-center">
          {selisihPenerimaan(lastDoc).length > 0 && (
            <button onClick={() => void openWaSelisih(lastDoc, namaUsaha).then((h) => { const m = pesanHasilWa(h); if (m) toast(m) })} className="h-11 px-3 rounded-lg bg-[#25D366] text-white font-semibold flex items-center gap-1.5 text-sm">
              <IconWa className="w-5 h-5" /> Lapor selisih
            </button>
          )}
          {(lastDoc.jenis === 'ORDER' || (lastDoc.jenis === 'KELUAR' && lastDoc.tujuan !== 'DIPAKAI' && lastDoc.tujuan !== 'RUSAK')) && (
            <button onClick={() => void openWa(lastDoc, namaUsaha).then((h) => { const m = pesanHasilWa(h); if (m) toast(m) })} className="h-11 px-3 rounded-lg bg-[#25D366] text-white font-semibold flex items-center gap-1.5">
              <IconWa className="w-5 h-5" /> Kirim WA
            </button>
          )}
          <button onClick={() => setPrint({ kind: 'doc', doc: lastDoc })} className="btn-primary h-11 px-3 flex items-center gap-1.5">
            <IconPrint className="w-5 h-5" /> Cetak / PDF
          </button>
          </div>
        </div>
      )}

      {jenis === 'KELUAR' && (
        <section className="card space-y-2">
          <h3 className="font-semibold">Barang keluar untuk apa?</h3>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(TUJUAN_INFO) as Tujuan[]).map((t) => (
              <button
                key={t}
                onClick={() => setDraft((d) => ({ ...d, tujuan: t }))}
                className={`min-h-12 px-3 py-2 rounded-lg text-sm font-medium text-left border-2 ${draft.tujuan === t ? 'border-rose-600 bg-rose-50 text-rose-700' : 'border-stone-200 bg-card'}`}
              >
                {TUJUAN_INFO[t].label}
              </button>
            ))}
          </div>
          <p className="text-xs text-stone-500">Dokumen: <b>{judulDok}</b>. Tujuan ini dipakai di dashboard (berapa yang dijual, dipakai, diretur, rusak).</p>
        </section>
      )}

      <section className="card space-y-3">
        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="lbl">Tanggal</label>
            <input type="date" value={draft.tanggal} onChange={(e) => setDraft({ ...draft, tanggal: e.target.value })} className="field" />
          </div>
          <div>
            <label className="lbl">{tInfo?.pihak ?? info.pihak}</label>
            <input value={draft.pihak} onChange={(e) => setPihak(e.target.value)} placeholder={tInfo?.pihakHint ?? info.pihakHint} className="field" list="supplier-list" />
            <datalist id="supplier-list">
              {suppliers.map((s) => (
                <option key={s.nama} value={s.nama} />
              ))}
            </datalist>
          </div>
        </div>
        {pakaiWa && (
          <div>
            <label className="lbl">No. WhatsApp {jenis === 'ORDER' || draft.tujuan === 'RETUR' ? 'pemasok' : 'penerima'} (opsional)</label>
            <input
              inputMode="tel"
              value={draft.pihakWa ?? ''}
              onChange={(e) => setDraft({ ...draft, pihakWa: e.target.value })}
              placeholder="08xxxxxxxxxx"
              className="field"
            />
          </div>
        )}
        {jenis === 'MASUK' && orders.length > 0 && (
          <div>
            <label className="lbl">Ambil dari Surat Permintaan (opsional)</label>
            <select value="" onChange={(e) => fromOrder(e.target.value)} className="field">
              <option value="">— Pilih permintaan yang barangnya datang —</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.noDok} • {o.pihak || 'tanpa pemasok'} • {o.items.length} barang
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="lbl">Keterangan (opsional)</label>
          <input value={draft.keterangan} onChange={(e) => setDraft({ ...draft, keterangan: e.target.value })} placeholder="Contoh: kiriman mingguan / urgent" className="field" />
        </div>
      </section>

      {jenis === 'ORDER' && <RestockPanel onAdd={(list) => {
        addItems(list)
        toast(`${list.length} barang dari saran restock masuk ke daftar.`)
      }} />}

      <section className="card space-y-3">
        <h3 className="font-semibold">Tambah barang</h3>
        <ItemPicker ref={picker} onPick={onPick} />
        {item && (
          <div key={item.sku + item.nama} className="rounded-lg bg-stone-50 p-4 space-y-3 animate-[pop_.15s_ease-out]">
            <div className="flex justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold leading-tight">{item.nama}</p>
                <p className="text-xs text-stone-400">{item.sku || 'Tanpa SKU'}</p>
              </div>
              <p className="text-sm text-right shrink-0">
                <span className="text-xs text-stone-400 block">Stok sistem</span>
                {fmtQty(item.stok)} {item.satuan}
              </p>
            </div>
            <JumlahInput ref={qtyRef} item={item} mode="pilih" onChange={setJml} onEnter={addItem} />
            <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan barang (opsional)" className="field" />
            <div className="flex gap-2">
              <button onClick={() => setItem(null)} className="btn-ghost flex-1">Batal</button>
              <button onClick={addItem} className="btn-primary flex-[2]">+ Masukkan ke daftar</button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-semibold">Daftar barang ({draft.items.length})</h3>
          {draft.items.length > 0 && (
            <button onClick={() => confirm('Kosongkan daftar?') && setDraft({ ...draft, items: [] })} className="text-sm text-rose-600">
              Kosongkan
            </button>
          )}
        </div>
        {draft.items.length === 0 ? (
          <p className="text-sm text-stone-400 py-4 text-center">Belum ada barang.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {draft.items.map((x, i) => (
              <li key={i} className="py-2.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{x.nama}</p>
                  {draft.refNo && (
                    <p className={`text-xs ${x.qtyPesan === x.qty ? 'text-emerald-600' : 'text-rose-600 font-medium'}`}>
                      {x.qtyPesan === undefined
                        ? 'Tidak ada di pesanan'
                        : x.qtyPesan === x.qty
                          ? `✓ Sesuai pesanan (${fmtQty(x.qtyPesan)})`
                          : `Dipesan ${fmtQty(x.qtyPesan)} • ${x.qty < x.qtyPesan ? 'kurang' : 'lebih'} ${fmtQty(Math.abs(x.qty - x.qtyPesan))}`}
                    </p>
                  )}
                  {x.catatan && <p className="text-xs text-stone-400 truncate">{x.catatan}</p>}
                </div>
                <input
                  inputMode="decimal"
                  value={x.unit ? x.unit.qty : x.qty}
                  onChange={(e) => {
                    const raw = parseFloat(e.target.value.replace(',', '.'))
                    const v = Number.isNaN(raw) ? 0 : raw
                    setDraft((d) => ({
                      ...d,
                      items: d.items.map((y, j) =>
                        j !== i ? y : y.unit ? { ...y, unit: { ...y.unit, qty: v }, qty: +(v * y.unit.isi).toFixed(3) } : { ...y, qty: v },
                      ),
                    }))
                  }}
                  className="w-16 h-10 text-center rounded-xl border border-stone-200 font-semibold"
                />
                <span className="text-xs text-stone-500 w-14 truncate">
                  {x.unit ? x.unit.satuan : x.satuan}
                  {x.unit && <span className="block text-[10px] text-stone-400">{fmtQty(x.qty)} {x.satuan}</span>}
                </span>
                <button onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== i) }))} className="p-2 text-stone-400 active:text-rose-600" aria-label="Hapus">
                  <IconTrash className="w-5 h-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft.items.length > 0 && (
          <>
            {draft.refNo && (
              <p className="text-xs text-stone-500 mt-2">
                Acuan: {draft.refNo}.{' '}
                <button className="underline" onClick={() => setDraft({ ...draft, refNo: undefined, items: draft.items.map((x) => ({ ...x, qtyPesan: undefined })) })}>
                  Lepas acuan
                </button>
              </p>
            )}
            <p className="text-right text-sm text-stone-500 mt-2">Total qty: {fmtQty(total)}</p>
            <button onClick={saveDoc} className={`mt-3 w-full h-14 rounded-lg text-white font-semibold ${ACCENT[jenis]}`}>
              Simpan {judulDok}
            </button>
          </>
        )}
      </section>
    </div>
  )
}
