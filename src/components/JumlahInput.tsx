import { forwardRef, useEffect, useMemo, useState } from 'react'
import type { Item, UnitQty } from '../lib/types'
import { fmtQty } from '../lib/util'
import QtyInput from './QtyInput'

export interface Jumlah {
  /** Jumlah dalam satuan dasar (yang dipakai untuk stok di Sheet). null = belum diisi / salah. */
  base: number | null
  /** Kalau diketik dalam satuan lain (mode pilih). */
  unit?: UnitQty
  /** Kalau diisi campuran, mis. "2 botol + 350 gr" (mode campur). */
  rincian?: string
}

interface Props {
  item: Item
  /** "pilih": pilih 1 satuan (Terima/Minta/Keluar). "campur": isi beberapa satuan sekaligus (Opname). */
  mode: 'pilih' | 'campur'
  onChange: (j: Jumlah) => void
  onEnter?: () => void
}

const parse = (s: string) => {
  if (!s.trim()) return null
  const n = parseFloat(s.replace(',', '.'))
  return Number.isNaN(n) || n < 0 ? null : n
}

/**
 * Input jumlah yang paham banyak satuan.
 * Contoh: Satuan dasar "gr", konversi "botol = 2000". Ketik 2 botol -> tersimpan 4000 gr.
 */
const JumlahInput = forwardRef<HTMLInputElement, Props>(function JumlahInput({ item, mode, onChange, onEnter }, ref) {
  const units = useMemo(() => {
    const list = [{ satuan: item.satuan || 'pcs', isi: 1 }, ...(item.konversi ?? []).filter((k) => k.satuan && k.isi > 0)]
    // satuan besar dulu (lebih umum dihitung)
    return list.sort((a, b) => b.isi - a.isi)
  }, [item])
  const base = item.satuan || 'pcs'
  const multi = units.length > 1

  // mode pilih
  const [unitIdx, setUnitIdx] = useState(0)
  const [qty, setQty] = useState('')
  // mode campur
  const [per, setPer] = useState<string[]>(() => units.map(() => ''))

  useEffect(() => {
    if (mode === 'pilih' || !multi) {
      const u = multi ? units[unitIdx] : { satuan: base, isi: 1 }
      const n = parse(qty)
      onChange({
        base: n === null ? null : +(n * u.isi).toFixed(3),
        unit: n !== null && u.isi !== 1 ? { satuan: u.satuan, isi: u.isi, qty: n } : undefined,
      })
    } else {
      const vals = per.map(parse)
      const filled = vals.some((v) => v !== null)
      const total = vals.reduce<number>((s, v, i) => s + (v ?? 0) * units[i].isi, 0)
      const parts = units.map((u, i) => (vals[i] ? { u, n: vals[i] as number } : null)).filter((x) => x !== null)
      const rincian =
        parts.length > 1 || (parts.length === 1 && parts[0].u.isi !== 1)
          ? parts.map((x) => `${fmtQty(x.n)} ${x.u.satuan}`).join(' + ')
          : undefined
      onChange({ base: filled ? +total.toFixed(3) : null, rincian })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qty, unitIdx, per, mode, multi])

  if (!multi) return <QtyInput ref={ref} value={qty} onChange={setQty} onEnter={onEnter} satuan={base} />

  if (mode === 'pilih') {
    const u = units[unitIdx]
    const n = parse(qty)
    return (
      <div className="space-y-2">
        <div className="flex gap-2 flex-wrap">
          {units.map((x, i) => (
            <button
              key={x.satuan}
              type="button"
              onClick={() => setUnitIdx(i)}
              className={`px-3 h-9 rounded-full text-sm border ${i === unitIdx ? 'bg-brand text-white border-brand' : 'bg-white border-stone-200 text-stone-600'}`}
            >
              {x.satuan}
              {x.isi !== 1 && <span className="opacity-70"> ({fmtQty(x.isi)} {base})</span>}
            </button>
          ))}
        </div>
        <QtyInput ref={ref} value={qty} onChange={setQty} onEnter={onEnter} satuan={u.satuan} />
        {n !== null && u.isi !== 1 && (
          <p className="text-sm text-stone-500 text-center">
            = <b>{fmtQty(+(n * u.isi).toFixed(3))}</b> {base}
          </p>
        )}
      </div>
    )
  }

  // mode campur: mis. 2 botol + 350 gr
  const vals = per.map(parse)
  const total = vals.reduce<number>((s, v, i) => s + (v ?? 0) * units[i].isi, 0)
  const set = (i: number, v: string) => setPer((p) => p.map((x, j) => (j === i ? v.replace(/[^0-9.,]/g, '') : x)))
  return (
    <div className="space-y-2">
      <QtyInput ref={ref} value={per[0]} onChange={(v) => set(0, v)} onEnter={onEnter} satuan={units[0].satuan} />
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${units.length - 1}, minmax(0,1fr))` }}>
        {units.slice(1).map((u, k) => (
          <label key={u.satuan} className="flex items-center gap-2 rounded-2xl border-2 border-stone-200 px-3 h-12 focus-within:border-brand bg-white">
            <span className="text-stone-400 text-sm">+</span>
            <input
              inputMode="decimal"
              value={per[k + 1]}
              onChange={(e) => set(k + 1, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
              placeholder="0"
              className="w-full min-w-0 text-lg font-semibold outline-none text-center"
            />
            <span className="text-xs text-stone-500 shrink-0">{u.satuan}</span>
          </label>
        ))}
      </div>
      <p className="text-xs text-stone-500 text-center">
        {units
          .filter((u) => u.isi !== 1)
          .map((u) => `1 ${u.satuan} = ${fmtQty(u.isi)} ${base}`)
          .join(' • ')}
        {vals.some((v) => v !== null) && (
          <>
            {' '}• Total <b className="text-stone-800">{fmtQty(+total.toFixed(3))} {base}</b>
          </>
        )}
      </p>
    </div>
  )
})

export default JumlahInput
