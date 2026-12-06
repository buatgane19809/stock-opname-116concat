import { forwardRef } from 'react'
import { IconMinus, IconPlus } from './Icons'

interface Props {
  value: string
  onChange: (v: string) => void
  onEnter?: () => void
  satuan?: string
}

const QtyInput = forwardRef<HTMLInputElement, Props>(function QtyInput({ value, onChange, onEnter, satuan }, ref) {
  const step = (d: number) => {
    const n = parseFloat(value.replace(',', '.')) || 0
    onChange(String(Math.max(0, +(n + d).toFixed(3))))
  }
  return (
    <div className="flex items-stretch gap-2">
      <button type="button" onClick={() => step(-1)} className="w-14 rounded-2xl bg-stone-100 active:bg-stone-200 grid place-items-center" aria-label="Kurangi">
        <IconMinus />
      </button>
      <div className="relative flex-1">
        <input
          ref={ref}
          autoFocus
          inputMode="decimal"
          enterKeyHint="done"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
          onFocus={(e) => e.target.select()}
          placeholder="0"
          className="w-full h-16 text-center text-3xl font-bold rounded-2xl border-2 border-stone-200 focus:border-brand outline-none"
        />
        {satuan && <span className="absolute right-3 bottom-1.5 text-xs text-stone-400">{satuan}</span>}
      </div>
      <button type="button" onClick={() => step(1)} className="w-14 rounded-2xl bg-brand text-white active:opacity-80 grid place-items-center" aria-label="Tambah">
        <IconPlus />
      </button>
    </div>
  )
})

export default QtyInput
