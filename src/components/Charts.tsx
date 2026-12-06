// Grafik kecil berbasis SVG (tanpa library). Warna kategori dipakai berurutan, tidak diulang.
import { useState, type ReactNode } from 'react'

export const SERI = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17']
export const STATUS = { bagus: '#0aac23', perhatian: '#fbb315', serius: '#f18a59', kritis: '#dc3c3d' }

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
export const angka = (n: number | null | undefined) => (n === null || n === undefined ? '-' : nf.format(n))
export const rupiah = (n: number | null | undefined) =>
  n === null || n === undefined ? '-' : 'Rp ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(n))

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

function Tip({ x, y, children }: { x: string; y: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 rounded-xl bg-[#111113] text-white text-xs px-3 py-2 shadow-lg whitespace-nowrap -translate-x-1/2 -translate-y-full"
      style={{ left: x, top: y - 8 }}
    >
      {children}
    </div>
  )
}

/** Garis 2 seri per hari (mis. jumlah dokumen masuk vs keluar), dengan garis bantu + tooltip saat disentuh. */
export function LineChart({
  data,
  series,
  height = 150,
}: {
  data: { label: string; values: number[] }[]
  series: { label: string; color: string }[]
  height?: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 360
  const H = height
  const pad = { l: 28, r: 16, t: 10, b: 22 }
  const max = Math.max(1, ...data.flatMap((d) => d.values))
  const niceMax = Math.ceil(max / Math.max(1, Math.ceil(max / 4))) * Math.max(1, Math.ceil(max / 4))
  const x = (i: number) => pad.l + (data.length <= 1 ? 0 : (i * (W - pad.l - pad.r)) / (data.length - 1))
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / niceMax)
  const ticks = [...new Set([0, Math.round(niceMax / 2), niceMax])]
  const every = Math.ceil(data.length / 6)
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-none"
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1))
          setHover(Math.max(0, Math.min(data.length - 1, i)))
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} fontSize={11} textAnchor="end" fill="var(--ink2)">
              {angka(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % every === 0 || i === data.length - 1 ? (
            <text key={i} x={x(i)} y={H - 6} fontSize={11} textAnchor="middle" fill="var(--ink2)">
              {d.label}
            </text>
          ) : null,
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--ink3)" strokeDasharray="3 3" />}
        {series.map((s, si) => (
          <g key={s.label}>
            <polyline
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              points={data.map((d, i) => `${x(i)},${y(d.values[si])}`).join(' ')}
            />
            {hover !== null && <circle cx={x(hover)} cy={y(data[hover].values[si])} r={4.5} fill={s.color} stroke="var(--card)" strokeWidth={2} />}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <Tip x={`${(x(hover) / W) * 100}%`} y={0}>
          <p className="font-semibold">{data[hover].label}</p>
          {series.map((s, si) => (
            <p key={s.label} className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
              {s.label}: {angka(data[hover].values[si])}
            </p>
          ))}
        </Tip>
      )}
    </div>
  )
}

/** Kolom vertikal 1 seri (mis. akurasi opname per sesi, 0–100%). */
export function ColumnChart({
  data,
  color = SERI[0],
  max = 100,
  suffix = '%',
  colorOf,
}: {
  data: { label: string; value: number | null; note?: string }[]
  color?: string
  max?: number
  suffix?: string
  colorOf?: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 360
  const H = 150
  const pad = { l: 8, r: 8, t: 22, b: 22 }
  const slot = (W - pad.l - pad.r) / Math.max(1, data.length)
  const bw = Math.min(24, slot - 6)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max)
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--line)" />
        {data.map((d, i) => {
          const cx = pad.l + slot * i + slot / 2
          const v = d.value ?? 0
          const top = y(v)
          const h = H - pad.b - top
          const c = colorOf && d.value !== null ? colorOf(v) : color
          const r = Math.min(4, h)
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <rect x={cx - slot / 2} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              {d.value !== null && h > 0 && (
                <path
                  d={`M${cx - bw / 2},${H - pad.b} V${top + r} Q${cx - bw / 2},${top} ${cx - bw / 2 + r},${top} H${cx + bw / 2 - r} Q${cx + bw / 2},${top} ${cx + bw / 2},${top + r} V${H - pad.b} Z`}
                  fill={c}
                />
              )}
              <text x={cx} y={top - 6} fontSize={11} textAnchor="middle" fill="var(--ink)" fontWeight={600}>
                {d.value === null ? '–' : `${angka(d.value)}${suffix}`}
              </text>
              <text x={cx} y={H - 6} fontSize={11} textAnchor="middle" fill="var(--ink2)">
                {d.label}
              </text>
            </g>
          )
        })}
      </svg>
      {hover !== null && data[hover].note && (
        <Tip x={`${((pad.l + slot * hover + slot / 2) / W) * 100}%`} y={20}>
          {data[hover].note}
        </Tip>
      )}
    </div>
  )
}

/** Donat untuk porsi kategori (maks 6 irisan, warna urut). Label + angka ada di legenda samping. */
export function Donut({ parts, center }: { parts: { label: string; value: number; note?: string }[]; center: ReactNode }) {
  const [hover, setHover] = useState<number | null>(null)
  const total = parts.reduce((s, p) => s + p.value, 0)
  const R = 70
  const r = 46
  let a0 = -Math.PI / 2
  const arcs = parts.map((p, i) => {
    const frac = total ? p.value / total : 0
    const a1 = a0 + frac * Math.PI * 2
    const large = a1 - a0 > Math.PI ? 1 : 0
    const pt = (rad: number, a: number) => `${80 + rad * Math.cos(a)},${80 + rad * Math.sin(a)}`
    const d =
      frac >= 0.9999
        ? `M80,${80 - R} A${R},${R} 0 1 1 79.99,${80 - R} L79.99,${80 - r} A${r},${r} 0 1 0 80,${80 - r} Z`
        : `M${pt(R, a0)} A${R},${R} 0 ${large} 1 ${pt(R, a1)} L${pt(r, a1)} A${r},${r} 0 ${large} 0 ${pt(r, a0)} Z`
    const out = { d, color: SERI[i % SERI.length], frac, i }
    a0 = a1
    return out
  })
  return (
    <div className="flex items-center gap-4">
      <div className="relative w-36 shrink-0">
        <svg viewBox="0 0 160 160" className="w-full h-auto" role="img">
          {total === 0 && <circle cx={80} cy={80} r={(R + r) / 2} fill="none" stroke="var(--line)" strokeWidth={R - r} />}
          {arcs.map((a) =>
            a.frac > 0 ? (
              <path
                key={a.i}
                d={a.d}
                fill={a.color}
                stroke="var(--card)"
                strokeWidth={2}
                opacity={hover === null || hover === a.i ? 1 : 0.35}
                onPointerEnter={() => setHover(a.i)}
                onPointerLeave={() => setHover(null)}
              />
            ) : null,
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center pointer-events-none">
          <div>{hover !== null ? <><p className="text-lg font-bold">{Math.round(arcs[hover].frac * 100)}%</p><p className="text-[10px] text-stone-500 max-w-16 leading-tight">{parts[hover].label}</p></> : center}</div>
        </div>
      </div>
      <ul className="flex-1 space-y-1.5 text-sm min-w-0">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: SERI[i % SERI.length] }} />
            <span className="flex-1 truncate">{p.label}</span>
            <span className="font-semibold tabular-nums">{p.note ?? angka(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Batang berpasangan per barang: stok sistem vs fisik (skala per baris, karena satuan beda-beda). */
export function PairBars({
  rows,
}: {
  rows: { nama: string; satuan: string; a: number; b: number; note?: string }[]
}) {
  return (
    <div className="space-y-3">
      <Legend items={[{ label: 'Stok sistem', color: SERI[0] }, { label: 'Fisik (hasil hitung)', color: SERI[1] }]} />
      {rows.map((r) => {
        const m = Math.max(r.a, r.b, 1e-9)
        const sel = r.b - r.a
        return (
          <div key={r.nama} className="text-sm">
            <div className="flex justify-between gap-2">
              <span className="truncate font-medium">{r.nama}</span>
              <span className={`shrink-0 text-xs font-semibold ${sel < 0 ? 'text-[var(--red)]' : sel > 0 ? 'text-stone-700' : 'text-[var(--green)]'}`}>
                {sel === 0 ? 'sesuai' : `${sel > 0 ? '+' : ''}${angka(sel)} ${r.satuan}`}
                {r.note ? ` • ${r.note}` : ''}
              </span>
            </div>
            <div className="mt-1 space-y-0.5">
              {[r.a, r.b].map((v, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="flex-1 h-3 bg-stone-100 rounded-r">
                    <div className="h-3 rounded-r" style={{ width: `${(Math.max(0, v) / m) * 100}%`, background: SERI[i] }} />
                  </div>
                  <span className="w-20 text-right text-xs tabular-nums text-stone-600">
                    {angka(v)} {r.satuan}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
