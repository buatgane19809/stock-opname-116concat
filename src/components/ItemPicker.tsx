import { Suspense, forwardRef, lazy, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import type { Item } from '../lib/types'
import { fmtQty, normalize } from '../lib/util'
import { IconPlus, IconScan, IconSearch } from './Icons'

// Library kamera cukup besar, jadi dimuat hanya saat tombol scan ditekan (tetap tersimpan untuk offline).
const ScannerModal = lazy(() => import('./ScannerModal'))

export interface PickerHandle {
  focus: () => void
  openCamera: () => void
}

interface Props {
  onPick: (item: Item, viaCamera: boolean) => void
}

/**
 * Cari barang dengan 3 cara:
 * 1. Scan kamera HP  2. Scanner genggam (mengetik SKU + Enter)  3. Ketik SKU / nama barang.
 * Semua pencarian dari data lokal (IndexedDB) -> instan & bisa offline.
 * Barang yang tidak ada di master tetap boleh dicatat (input nama manual).
 */
const ItemPicker = forwardRef<PickerHandle, Props>(function ItemPicker({ onPick }, ref) {
  const { master } = useApp()
  const [q, setQ] = useState('')
  const [cam, setCam] = useState(false)
  // Tombol "Pindai" di portal / tab bar: buka kamera langsung saat halaman terbuka.
  useEffect(() => {
    if (sessionStorage.getItem('bukaPindai')) {
      sessionStorage.removeItem('bukaPindai')
      setCam(true)
    }
  }, [])
  const [manual, setManual] = useState<{ sku: string; nama: string; satuan: string } | null>(null)
  const [open, setOpen] = useState(false)
  const [kat, setKat] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const items = useMemo(() => master?.items ?? [], [master])

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    openCamera: () => setCam(true),
  }))

  const bySku = useMemo(() => {
    const m = new Map<string, Item>()
    for (const it of items) if (it.sku) m.set(normalize(it.sku), it)
    return m
  }, [items])

  // Tutup daftar kalau user mengetuk di luar kotak pencarian.
  useEffect(() => {
    if (!open) return
    const h = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', h)
    return () => document.removeEventListener('pointerdown', h)
  }, [open])

  const kategoriList = useMemo(() => {
    const set = new Set<string>()
    for (const it of items) if (it.kategori) set.add(it.kategori)
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [items])

  // Saat kotak pencarian diketuk tanpa ketikan: tampilkan semua barang (bisa difilter per kategori).
  const browse = useMemo(() => {
    return items
      .filter((it) => !kat || it.kategori === kat)
      .slice()
      .sort((a, b) => (a.kategori || '').localeCompare(b.kategori || '') || a.nama.localeCompare(b.nama))
  }, [items, kat])

  const results = useMemo(() => {
    const s = normalize(q)
    if (!s) return []
    const words = s.split(' ')
    const scored: { it: Item; score: number }[] = []
    for (const it of items) {
      const sku = normalize(it.sku)
      const nama = normalize(it.nama)
      let score = 0
      if (sku && sku === s) score = 100
      else if (sku && sku.startsWith(s)) score = 60
      else if (nama.startsWith(s)) score = 50
      else if (words.every((w) => nama.includes(w) || sku.includes(w))) score = 20
      if (score) scored.push({ it, score })
    }
    return scored.sort((a, b) => b.score - a.score || a.it.nama.localeCompare(b.it.nama)).slice(0, 30).map((x) => x.it)
  }, [q, items])

  const pick = useCallback(
    (it: Item, viaCamera = false) => {
      setQ('')
      setManual(null)
      setOpen(false)
      onPick(it, viaCamera)
    },
    [onPick],
  )

  const looksLikeCode = (s: string) => /^[A-Za-z0-9\-_.]{3,}$/.test(s) && /\d/.test(s)

  const startManual = (text: string) => {
    const t = text.trim()
    setManual(looksLikeCode(t) ? { sku: t, nama: '', satuan: '' } : { sku: '', nama: t, satuan: '' })
  }

  const submitQuery = () => {
    const s = normalize(q)
    if (!s) return
    const exact = bySku.get(s)
    if (exact) return pick(exact)
    if (results.length === 1) return pick(results[0])
    if (results.length === 0) startManual(q)
  }

  const onScan = useCallback(
    (code: string) => {
      setCam(false)
      const found = bySku.get(normalize(code))
      if (found) pick(found, true)
      else {
        setQ('')
        setManual({ sku: code, nama: '', satuan: '' })
      }
    },
    [bySku, pick],
  )

  return (
    <div ref={boxRef} className="scroll-mt-24">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400">
            <IconSearch className="w-5 h-5" />
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setManual(null)
              setOpen(true)
            }}
            onClick={() => {
              setOpen(true)
              setTimeout(() => boxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50)
            }}
            onKeyDown={(e) => e.key === 'Enter' && submitQuery()}
            enterKeyHint="search"
            placeholder="Scan / ketik SKU atau nama barang"
            className="w-full h-14 pl-10 pr-3 rounded-lg border-2 border-stone-200 focus:border-brand outline-none text-base bg-card"
          />
        </div>
        <button
          type="button"
          onClick={() => setCam(true)}
          className="h-14 w-14 shrink-0 rounded-lg bg-brand text-white grid place-items-center active:opacity-80 shadow-sm"
          aria-label="Scan pakai kamera"
        >
          <IconScan className="w-7 h-7" />
        </button>
      </div>

      {open && !q && !manual && items.length > 0 && (
        <div className="mt-2 rounded-lg border border-stone-200 bg-card overflow-hidden shadow-sm">
          {kategoriList.length > 1 && (
            <div className="flex gap-2 overflow-x-auto px-3 py-2 border-b border-stone-100 no-scrollbar">
              {['', ...kategoriList].map((k) => (
                <button
                  key={k || '__semua'}
                  type="button"
                  onClick={() => setKat(k)}
                  className={`shrink-0 px-3 h-8 rounded-full text-sm border ${
                    kat === k ? 'bg-brand text-white border-brand' : 'bg-card text-stone-600 border-stone-200'
                  }`}
                >
                  {k || 'Semua'}
                </button>
              ))}
            </div>
          )}
          <div className="max-h-[55vh] overflow-y-auto divide-y divide-stone-100 overscroll-contain">
            {browse.map((it) => (
              <Row key={(it.sku || '') + it.nama} it={it} onPick={pick} />
            ))}
          </div>
          <div className="flex justify-between items-center px-4 py-2 border-t border-stone-100 text-xs text-stone-500">
            <span>{browse.length} barang · ketik untuk mencari</span>
            <button type="button" onClick={() => setOpen(false)} className="text-brand font-medium px-2 py-1">
              Tutup
            </button>
          </div>
        </div>
      )}

      {q && !manual && (
        <div className="mt-2 rounded-lg border border-stone-200 bg-card overflow-hidden divide-y divide-stone-100 shadow-sm">
          {results.map((it) => (
            <Row key={(it.sku || '') + it.nama} it={it} onPick={pick} />
          ))}
          <button onClick={() => startManual(q)} className="w-full text-left px-4 py-3 text-brand font-medium flex items-center gap-2 active:bg-stone-50">
            <IconPlus className="w-5 h-5" /> Catat barang baru: “{q}”
          </button>
        </div>
      )}

      {manual && (
        <div className="mt-2 rounded-lg border-2 border-dashed border-amber-300 bg-amber-50 p-4 space-y-3">
          <p className="text-sm text-amber-800 font-medium">Barang belum ada di daftar. Isi data singkat:</p>
          <input
            autoFocus={!manual.nama}
            value={manual.nama}
            onChange={(e) => setManual({ ...manual, nama: e.target.value })}
            placeholder="Nama barang (wajib)"
            className="w-full h-12 px-3 rounded-xl border border-amber-200 bg-card outline-none focus:border-brand"
          />
          <div className="flex gap-2">
            <input
              value={manual.sku}
              onChange={(e) => setManual({ ...manual, sku: e.target.value })}
              placeholder="SKU (boleh kosong)"
              className="flex-1 min-w-0 h-12 px-3 rounded-xl border border-amber-200 bg-card outline-none focus:border-brand"
            />
            <input
              autoFocus={!!manual.nama}
              value={manual.satuan}
              onChange={(e) => setManual({ ...manual, satuan: e.target.value })}
              placeholder="Satuan"
              className="w-28 h-12 px-3 rounded-xl border border-amber-200 bg-card outline-none focus:border-brand"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={() => setManual(null)} className="flex-1 h-12 rounded-xl bg-card border border-stone-200 font-medium">
              Batal
            </button>
            <button
              disabled={!manual.nama.trim()}
              onClick={() => pick({ sku: manual.sku.trim(), nama: manual.nama.trim(), satuan: manual.satuan.trim(), stok: null, baru: true })}
              className="flex-1 h-12 rounded-xl bg-brand text-white font-semibold disabled:opacity-40"
            >
              Pakai barang ini
            </button>
          </div>
        </div>
      )}

      {!items.length && (
        <p className="mt-2 text-xs text-amber-700">Daftar barang belum diunduh. Saat ada internet, buka Ringkasan lalu ketuk “Perbarui Daftar Barang”.</p>
      )}

      {cam && (
        <Suspense fallback={<div className="fixed inset-0 z-50 bg-black/90 grid place-items-center text-white">Membuka kamera…</div>}>
          <ScannerModal onResult={onScan} onClose={() => setCam(false)} />
        </Suspense>
      )}
    </div>
  )
})

function Row({ it, onPick }: { it: Item; onPick: (it: Item) => void }) {
  return (
    <button type="button" onClick={() => onPick(it)} className="w-full text-left px-4 py-3 active:bg-stone-50 flex justify-between gap-3">
      <span>
        <span className="font-medium">{it.nama}</span>
        {(it.sku || it.kategori) && (
          <span className="block text-xs text-stone-400">{[it.sku, it.kategori].filter(Boolean).join(' · ')}</span>
        )}
      </span>
      <span className="text-xs text-stone-500 whitespace-nowrap self-center">
        Stok {fmtQty(it.stok)} {it.satuan}
      </span>
    </button>
  )
}

export default ItemPicker
