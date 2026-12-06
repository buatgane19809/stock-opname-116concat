import { useMemo, useState, type ReactNode } from 'react'
import { useApp } from '../lib/app'
import { useDashboard } from '../lib/dash'
import { brand } from '../lib/brand'
import { tanggalPanjang } from '../lib/util'
import type { DashItem, Dashboard as D, Level } from '../lib/types'
import RingkasanAtas from './RingkasanAtas'
import { ColumnChart, Donut, Legend, LineChart, PairBars, SERI, STATUS, angka, rupiah } from '../components/Charts'
import { IconPrint, IconWa, IconCart, IconClipboard, IconTrash } from '../components/Icons'

type Go = 'ORDER' | 'SO' | 'KOREKSI'

const LEVEL: Record<Level, { label: string; icon: string; color: string; bg: string }> = {
  kritis: { label: 'Kritis', icon: '⛔', color: 'var(--st-bad)', bg: 'var(--bg-bad)' },
  perhatian: { label: 'Perhatian', icon: '⚠️', color: 'var(--st-warn)', bg: 'var(--bg-warn)' },
  info: { label: 'Info', icon: 'ℹ️', color: 'var(--st-info)', bg: 'var(--bg-info)' },
  bagus: { label: 'Bagus', icon: '✅', color: 'var(--st-ok)', bg: 'var(--bg-ok)' },
}

const RESTOCK: Record<DashItem['restock'], { label: string; icon: string; color: string }> = {
  SEKARANG: { label: 'Pesan sekarang', icon: '⛔', color: 'var(--st-bad)' },
  SEGERA: { label: 'Segera', icon: '⚠️', color: 'var(--st-warn)' },
  AMAN: { label: 'Aman', icon: '✓', color: 'var(--st-ok)' },
  KURANG_DATA: { label: 'Data kurang', icon: '·', color: 'var(--ink2)' },
}
const SO_STATUS: Record<DashItem['statusSO'], { label: string; icon: string; color: string }> = {
  KURANG: { label: 'Kurang', icon: '▼', color: 'var(--st-bad)' },
  LEBIH: { label: 'Lebih', icon: '▲', color: 'var(--st-lebih)' },
  SESUAI: { label: 'Sesuai', icon: '✓', color: 'var(--st-ok)' },
  BELUM: { label: 'Belum dihitung', icon: '○', color: 'var(--ink2)' },
}

const pendek = (ymd: string) => {
  const [, m, d] = ymd.split('-')
  return `${+d}/${+m}`
}
/** Stok sistem saat opname (fisik - selisih); kalau belum dihitung pakai stok sistem sekarang. */
const sistemSO = (i: DashItem) => (i.fisik !== null && i.selisih !== null ? +(i.fisik - i.selisih).toFixed(3) : i.stokSistem)
const hariLalu = (ymd: string | null) => {
  if (!ymd) return null
  const ms = Date.now() - new Date(ymd + 'T00:00:00').getTime()
  return Math.max(0, Math.floor(ms / 86400000))
}

function Card({ title, sub, children, right, className = '' }: { title: string; sub?: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`card break-inside-avoid ${className}`}>
      <div className="flex items-start gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold">{title}</h3>
          {sub && <p className="text-xs text-stone-500">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Level }) {
  const t = tone ? LEVEL[tone] : null
  return (
    <div className="card break-inside-avoid !p-3.5">
      <p className="text-xs text-stone-500 flex items-center gap-1">
        {t && <span aria-label={t.label}>{t.icon}</span>}
        {label}
      </p>
      <p className="text-2xl font-bold tabular-nums mt-0.5" style={t ? { color: t.color } : undefined}>
        {value}
      </p>
      {sub && <p className="text-xs text-stone-500 mt-0.5">{sub}</p>}
    </div>
  )
}

function ringkasanWa(d: D, nama: string): string {
  const k = d.kpi
  const L = [
    `*RINGKASAN STOK ${nama.toUpperCase()}*`,
    `Periode ${tanggalPanjang(d.periode.dari)} – ${tanggalPanjang(d.periode.sampai)}`,
    '',
    `• Barang aktif: ${k.barangAktif}`,
    `• Perlu pesan sekarang: ${k.perluRestock} (segera: ${k.segera})`,
    `• Selisih kurang saat opname: ${k.selisihKurang} barang${k.nilaiKurang ? ` (${rupiah(k.nilaiKurang)})` : ''}`,
    `• Akurasi opname terakhir: ${k.akurasi === null ? '-' : angka(k.akurasi) + '%'}`,
    `• Barang masuk: ${k.masukTrx} dokumen | keluar: ${k.keluarTrx} dokumen`,
  ]
  const keluar = d.keluarPerTujuan.filter((t) => t.trx > 0)
  if (keluar.length) L.push('', '*Barang keluar per tujuan*', ...keluar.map((t) => `• ${t.label}: ${t.trx} dok${t.nilai ? ` (${rupiah(t.nilai)})` : ''}`))
  const penting = d.insight.filter((i) => i.level === 'kritis' || i.level === 'perhatian').slice(0, 5)
  if (penting.length) L.push('', '*Perlu tindakan*', ...penting.map((i) => `• ${i.judul}: ${i.isi}`))
  if (d.jadwal.length) L.push('', '*Jadwal pesan 7 hari*', ...d.jadwal.slice(0, 5).map((j) => `• ${pendek(j.tanggal)}: ${j.barang.slice(0, 6).join(', ')}${j.barang.length > 6 ? '…' : ''}`))
  return L.join('\n')
}

export default function Dashboard({ go }: { go: (t: Go) => void }) {
  const { master } = useApp()
  const nama = master?.pengaturan?.Nama_Usaha || brand.name
  const outlet = master?.pengaturan?.Nama_Outlet || ''
  const [hari, setHari] = useState(30)
  const { data, loading, refresh } = useDashboard(hari)
  const [cari, setCari] = useState('')
  const [fStatus, setFStatus] = useState<'SEMUA' | 'SELISIH' | 'PESAN' | 'BELUM'>('SEMUA')
  const [tabel, setTabel] = useState(false)

  const items = useMemo(() => {
    if (!data) return []
    const q = cari.trim().toLowerCase()
    return data.items
      .filter((i) => !q || `${i.nama} ${i.sku} ${i.kategori}`.toLowerCase().includes(q))
      .filter((i) =>
        fStatus === 'SELISIH' ? i.statusSO === 'KURANG' || i.statusSO === 'LEBIH' : fStatus === 'PESAN' ? i.restock === 'SEKARANG' || i.restock === 'SEGERA' : fStatus === 'BELUM' ? i.statusSO === 'BELUM' : true,
      )
      .sort((a, b) => {
        const rank = (x: DashItem) => (x.restock === 'SEKARANG' ? 0 : x.statusSO === 'KURANG' ? 1 : x.restock === 'SEGERA' ? 2 : x.statusSO === 'LEBIH' ? 3 : 4)
        return rank(a) - rank(b) || a.nama.localeCompare(b.nama)
      })
  }, [data, cari, fStatus])

  if (!data)
    return (
      <div className="card text-center py-12 space-y-3">
        <p className="font-semibold">{loading ? 'Menyiapkan dashboard…' : 'Dashboard belum ada di HP ini'}</p>
        <p className="text-sm text-stone-500">{loading ? 'Mengambil data dari Google Sheet.' : 'Sambungkan internet lalu muat ulang.'}</p>
        {!loading && (
          <button onClick={refresh} className="btn-primary px-6">
            Muat dashboard
          </button>
        )}
      </div>
    )

  const k = data.kpi
  const selisihTop = data.items
    .filter((i) => i.selisih !== null && i.stokSistem !== null && i.fisik !== null && i.selisih !== 0)
    .sort((a, b) => (data.punyaHarga ? Math.abs(b.nilaiSelisih ?? 0) - Math.abs(a.nilaiSelisih ?? 0) : 0) || Math.abs((b.selisih ?? 0) / (b.stokSistem || 1)) - Math.abs((a.selisih ?? 0) / (a.stokSistem || 1)))
    .slice(0, 8)
  const keluarParts = data.keluarPerTujuan.map((t) => ({
    label: t.label,
    value: data.punyaHarga && (t.nilai ?? 0) > 0 ? (t.nilai ?? 0) : t.trx,
    note: data.punyaHarga && (t.nilai ?? 0) > 0 ? rupiah(t.nilai) : `${t.trx} dok`,
  }))
  const totalKeluarDok = data.keluarPerTujuan.reduce((s, t) => s + t.trx, 0)
  const cepatHabis = data.items
    .filter((i) => i.habisDalam !== null && (i.pakaiPerHari ?? 0) > 0)
    .sort((a, b) => (a.habisDalam ?? 0) - (b.habisDalam ?? 0))
    .slice(0, 6)
  const diam = data.items.filter((i) => (i.stokKini ?? 0) > 0 && i.masuk === 0 && i.keluar === 0 && !(i.pakaiPerHari ?? 0)).slice(0, 8)
  const akDelta = k.akurasi !== null && k.akurasiSebelum !== null ? k.akurasi - k.akurasiSebelum : null
  const lastSo = hariLalu(k.opnameTerakhir)
  const fetched = data.fetchedAt ? new Date(data.fetchedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-'

  return (
    <div className="space-y-4 dash">
      {/* Judul khusus saat dicetak / disimpan PDF */}
      <div className="hidden print:block border-b-2 border-black pb-2 mb-2">
        <h1 className="text-xl font-bold">Dashboard Stok — {nama}{outlet && ` (${outlet})`}</h1>
        <p className="text-sm">
          Periode {tanggalPanjang(data.periode.dari)} s/d {tanggalPanjang(data.periode.sampai)} • dicetak {new Date().toLocaleString('id-ID')}
        </p>
      </div>

      <RingkasanAtas data={data} hari={hari} setHari={setHari} loading={loading} refresh={refresh} go={go} />

      <div className="flex flex-wrap gap-2 print:hidden">
        <button onClick={() => window.print()} className="btn brand lg">
          <IconPrint className="w-5 h-5" /> Simpan PDF / Cetak
        </button>
        <button
          onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(ringkasanWa(data, nama))}`, '_blank', 'noopener')}
          className="btn lg"
          style={{ background: '#25D366', color: '#fff', boxShadow: 'none' }}
        >
          <IconWa className="w-5 h-5" /> Kirim ringkasan WA
        </button>
        <button onClick={() => go('KOREKSI')} className="btn lg">
          <IconTrash className="w-5 h-5" /> Koreksi data
        </button>
      </div>
      <p className="tiny print:hidden">
        Data per {fetched}
        {!navigator.onLine && ' • tanpa internet, menampilkan data terakhir'}
      </p>

      <div className="gh" style={{ paddingTop: 4 }}>ANGKA LENGKAP</div>
      {/* KPI */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Barang aktif" value={angka(k.barangAktif)} sub={data.punyaHarga ? `Nilai stok ${rupiah(k.nilaiStok)}` : 'isi Harga_Beli untuk nilai Rp'} />
        <Kpi label="Perlu pesan sekarang" value={angka(k.perluRestock)} sub={`+${k.segera} segera (≤ 3 hari)`} tone={k.perluRestock ? 'kritis' : 'bagus'} />
        <Kpi
          label="Selisih kurang"
          value={angka(k.selisihKurang)}
          sub={k.nilaiKurang ? `≈ ${rupiah(k.nilaiKurang)} hilang` : `${k.selisihLebih} barang lebih`}
          tone={k.selisihKurang ? 'perhatian' : 'bagus'}
        />
        <Kpi
          label="Akurasi opname"
          value={k.akurasi === null ? '–' : `${angka(k.akurasi)}%`}
          sub={akDelta === null ? 'sesi terakhir' : `${akDelta >= 0 ? '▲' : '▼'} ${angka(Math.abs(akDelta))} poin dari sesi sebelumnya`}
          tone={k.akurasi === null ? undefined : k.akurasi >= 90 ? 'bagus' : k.akurasi >= 75 ? 'perhatian' : 'kritis'}
        />
        <Kpi label="Dokumen masuk" value={angka(k.masukTrx)} sub={`${angka(k.masukQty)} total qty`} />
        <Kpi label="Dokumen keluar" value={angka(k.keluarTrx)} sub={`${angka(k.keluarQty)} total qty`} />
        <Kpi
          label="Opname terakhir"
          value={lastSo === null ? '–' : lastSo === 0 ? 'Hari ini' : `${lastSo} hr lalu`}
          sub={k.opnameTerakhir ? tanggalPanjang(k.opnameTerakhir) : 'belum pernah'}
          tone={lastSo === null || lastSo >= 7 ? 'perhatian' : 'bagus'}
        />
        <Kpi label="Belum dihitung" value={angka(data.items.filter((i) => i.statusSO === 'BELUM').length)} sub="barang tanpa hasil opname" />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Insight otomatis */}
        <Card title="Yang perlu kamu tahu" sub="Dibaca otomatis dari data stok, opname, dan transaksi" className="md:row-span-2">
          <ul className="space-y-2">
            {data.insight.map((i, n) => {
              const L = LEVEL[i.level]
              return (
                <li key={n} className="rounded-lg p-3 flex gap-3" style={{ background: L.bg }}>
                  <span className="text-lg leading-none mt-0.5" aria-hidden>
                    {L.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold" style={{ color: L.color }}>
                      <span className="text-[10px] uppercase tracking-wide mr-1.5 opacity-80">{L.label}</span>
                      {i.judul}
                    </p>
                    <p className="text-sm text-stone-700">{i.isi}</p>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="flex gap-2 mt-3 print:hidden">
            {k.perluRestock + k.segera > 0 && (
              <button onClick={() => go('ORDER')} className="flex-1 h-11 rounded-lg bg-brand text-white text-sm font-semibold flex items-center justify-center gap-1.5">
                <IconCart className="w-5 h-5" /> Buat Surat Permintaan
              </button>
            )}
            <button onClick={() => go('SO')} className="flex-1 h-11 rounded-lg bg-brand-soft text-brand text-sm font-semibold flex items-center justify-center gap-1.5">
              <IconClipboard className="w-5 h-5" /> Mulai opname
            </button>
          </div>
        </Card>

        {/* Jadwal pesan */}
        <Card title="Jadwal pesan 7 hari ke depan" sub="Kapan tiap barang harus dipesan supaya tidak kehabisan">
          {data.jadwal.length === 0 ? (
            <p className="text-sm text-stone-500">Tidak ada barang yang perlu dipesan dalam 7 hari. 👍</p>
          ) : (
            <ol className="space-y-2">
              {data.jadwal.map((j) => {
                const telat = j.tanggal <= data.periode.sampai
                return (
                  <li key={j.tanggal} className="flex gap-3">
                    <span
                      className="w-14 shrink-0 rounded-xl text-center py-1.5 text-xs font-bold"
                      style={{ background: telat ? 'var(--bg-bad)' : 'var(--card2)', color: telat ? 'var(--st-bad)' : 'var(--ink)' }}
                    >
                      {telat ? 'HARI INI' : pendek(j.tanggal)}
                    </span>
                    <span className="text-sm text-stone-700 pt-1">{j.barang.join(', ')}</span>
                  </li>
                )
              })}
            </ol>
          )}
        </Card>

        {/* Barang keluar per tujuan */}
        <Card title="Barang keluar per tujuan" sub={data.punyaHarga ? 'Berdasarkan nilai rupiah' : 'Berdasarkan jumlah dokumen'}>
          <Donut parts={keluarParts} center={<><p className="text-xl font-bold">{totalKeluarDok}</p><p className="text-[10px] text-stone-500">dokumen</p></>} />
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Stok sistem vs fisik" sub={`Barang dengan selisih terbesar saat opname terakhir${data.punyaHarga ? ' (urut nilai Rp)' : ''}`}>
          {selisihTop.length === 0 ? (
            <p className="text-sm text-stone-500">Belum ada selisih. Lakukan opname untuk membandingkan stok sistem dan fisik.</p>
          ) : (
            <PairBars
              rows={selisihTop.map((i) => ({ nama: i.nama, satuan: i.satuan, a: sistemSO(i) ?? 0, b: i.fisik ?? 0, note: i.nilaiSelisih ? rupiah(i.nilaiSelisih) : undefined }))}
            />
          )}
        </Card>

        <Card title="Aktivitas harian" sub="Jumlah dokumen per hari">
          <div className="mb-2">
            <Legend items={[{ label: 'Masuk', color: SERI[0] }, { label: 'Keluar', color: SERI[1] }]} />
          </div>
          <LineChart
            data={data.harian.slice(-Math.min(data.harian.length, hari)).map((h) => ({ label: pendek(h.tanggal), values: [h.masukTrx, h.keluarTrx] }))}
            series={[{ label: 'Masuk', color: SERI[0] }, { label: 'Keluar', color: SERI[1] }]}
          />
        </Card>

        <Card title="Akurasi opname per sesi" sub="% barang yang fisiknya sama persis dengan stok sistem">
          {data.sesiSO.length === 0 ? (
            <p className="text-sm text-stone-500">Belum ada sesi opname.</p>
          ) : (
            <ColumnChart
              data={data.sesiSO.map((s) => ({ label: pendek(s.tanggal), value: s.akurasi, note: `${s.sesuai} dari ${s.dihitung} barang sesuai` }))}
              colorOf={(v) => (v >= 90 ? STATUS.bagus : v >= 75 ? STATUS.perhatian : STATUS.kritis)}
            />
          )}
        </Card>

        <Card title="Paling cepat habis" sub="Perkiraan dari pemakaian rata-rata per hari">
          {cepatHabis.length === 0 ? (
            <p className="text-sm text-stone-500">Butuh minimal 2x opname untuk menghitung pemakaian.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {cepatHabis.map((i) => (
                <li key={i.sku + i.nama} className="py-2 flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 truncate">{i.nama}</span>
                  <span className="text-xs text-stone-500 tabular-nums">
                    {angka(i.pakaiPerHari)} {i.satuan}/hari
                  </span>
                  <span className="w-20 text-right font-semibold tabular-nums" style={{ color: (i.habisDalam ?? 99) <= 3 ? STATUS.kritis : 'var(--ink)' }}>
                    {angka(i.habisDalam)} hari
                  </span>
                </li>
              ))}
            </ul>
          )}
          {diam.length > 0 && (
            <div className="mt-3 pt-3 border-t border-stone-100">
              <p className="text-xs font-semibold text-stone-500 mb-1">Barang diam (tidak bergerak di periode ini)</p>
              <p className="text-sm text-stone-700">{diam.map((i) => i.nama).join(', ')}</p>
            </div>
          )}
        </Card>
      </div>

      {/* Monitoring stok */}
      <Card
        title="Monitoring stok"
        sub="Stok sistem, hasil hitung fisik, selisih, dan status pesan"
        right={
          <button onClick={() => setTabel((t) => !t)} className="text-xs text-brand underline print:hidden">
            {tabel ? 'Tampilan kartu' : 'Tampilan tabel'}
          </button>
        }
      >
        <div className="space-y-2 print:hidden">
          <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari barang / kategori…" className="field" />
          <div className="hscroll flex gap-2 overflow-x-auto pb-1">
            {(
              [
                ['SEMUA', 'Semua'],
                ['PESAN', 'Perlu pesan'],
                ['SELISIH', 'Ada selisih'],
                ['BELUM', 'Belum dihitung'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} onClick={() => setFStatus(v)} className={`fchip shrink-0 ${fStatus === v ? 'on' : ''}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className={`${tabel ? '' : 'hidden'} print:block overflow-x-auto mt-3`}>
          <table className="w-full text-sm">
            <thead className="text-xs text-stone-500 text-left">
              <tr className="border-b border-stone-200">
                <th className="py-2 pr-2 font-medium">Barang</th>
                <th className="py-2 px-2 font-medium text-right">Seharusnya</th>
                <th className="py-2 px-2 font-medium text-right">Fisik</th>
                <th className="py-2 px-2 font-medium text-right">Selisih</th>
                <th className="py-2 px-2 font-medium">Status opname</th>
                <th className="py-2 pl-2 font-medium">Status restock</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.sku + i.nama} className="border-b border-stone-100">
                  <td className="py-2 pr-2">
                    {i.nama}
                    <span className="block text-[11px] text-stone-400">{i.satuan}</span>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums">{angka(sistemSO(i))}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{angka(i.fisik)}</td>
                  <td className="py-2 px-2 text-right tabular-nums font-semibold">{i.selisih === null ? '-' : `${i.selisih > 0 ? '+' : ''}${angka(i.selisih)}`}</td>
                  <td className="py-2 px-2 whitespace-nowrap" style={{ color: SO_STATUS[i.statusSO].color }}>
                    {SO_STATUS[i.statusSO].icon} {SO_STATUS[i.statusSO].label}
                  </td>
                  <td className="py-2 pl-2 whitespace-nowrap" style={{ color: RESTOCK[i.restock].color }}>
                    {RESTOCK[i.restock].icon} {RESTOCK[i.restock].label}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className={`${tabel ? 'hidden' : ''} print:hidden mt-3 divide-y divide-stone-100`}>
          {items.slice(0, 60).map((i) => (
            <li key={i.sku + i.nama} className="py-2.5">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{i.nama}</p>
                  <p className="text-xs text-stone-500">
                    Sistem {angka(sistemSO(i))} • Fisik {angka(i.fisik)} {i.satuan}
                    {i.tglSO && ` • dihitung ${pendek(i.tglSO)}`}
                  </p>
                </div>
                {i.selisih !== null && i.selisih !== 0 && (
                  <span className="text-sm font-semibold tabular-nums" style={{ color: i.selisih < 0 ? STATUS.kritis : 'var(--st-lebih)' }}>
                    {i.selisih > 0 ? '+' : ''}
                    {angka(i.selisih)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 mt-1 text-[11px] font-medium">
                <span className="px-2 py-0.5 rounded-full bg-stone-100" style={{ color: SO_STATUS[i.statusSO].color }}>
                  {SO_STATUS[i.statusSO].icon} {SO_STATUS[i.statusSO].label}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-stone-100" style={{ color: RESTOCK[i.restock].color }}>
                  {RESTOCK[i.restock].icon} {RESTOCK[i.restock].label}
                  {i.restock !== 'AMAN' && i.restock !== 'KURANG_DATA' && i.saranQty > 0 && ` • pesan ${angka(i.saranQty)} ${i.satuan}`}
                </span>
                {i.habisDalam !== null && <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">habis ±{angka(i.habisDalam)} hari</span>}
              </div>
            </li>
          ))}
          {items.length > 60 && <li className="py-2 text-xs text-stone-400">+{items.length - 60} barang lain, pakai pencarian atau tampilan tabel.</li>}
          {items.length === 0 && <li className="py-6 text-center text-sm text-stone-400">Tidak ada barang yang cocok.</li>}
        </ul>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Rekap per petugas" sub={`${data.periode.hari} hari terakhir`}>
          {data.pic.length === 0 ? (
            <p className="text-sm text-stone-500">Belum ada transaksi di periode ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-stone-500 text-left">
                  <tr className="border-b border-stone-200">
                    <th className="py-2 pr-2 font-medium">Petugas</th>
                    <th className="py-2 px-2 font-medium text-right">Dok masuk</th>
                    <th className="py-2 px-2 font-medium text-right">Dok keluar</th>
                    <th className="py-2 pl-2 font-medium text-right">Hitungan SO</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.pic].sort((a, b) => b.trxMasuk + b.trxKeluar + b.entriSO - (a.trxMasuk + a.trxKeluar + a.entriSO)).map((p) => (
                    <tr key={p.nama} className="border-b border-stone-100">
                      <td className="py-2 pr-2 font-medium">{p.nama}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{p.trxMasuk}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{p.trxKeluar}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{p.entriSO}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Performa pemasok" sub="Ketepatan kiriman dibanding Surat Permintaan">
          {data.supplier.length === 0 ? (
            <p className="text-sm text-stone-500">Belum ada penerimaan dari pemasok di periode ini.</p>
          ) : (
            <ul className="space-y-3">
              {data.supplier.map((s) => (
                <li key={s.nama} className="text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium truncate">{s.nama}</span>
                    <span className="text-xs text-stone-500 shrink-0">
                      {s.kiriman} kiriman{s.rataKirimHari !== null && ` • rata-rata ${angka(s.rataKirimHari)} hari sampai`}
                    </span>
                  </div>
                  {s.persen !== null ? (
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-3 bg-stone-100 rounded-r">
                        <div className="h-3 rounded-r" style={{ width: `${s.persen}%`, background: s.persen >= 90 ? STATUS.bagus : s.persen >= 75 ? STATUS.perhatian : STATUS.kritis }} />
                      </div>
                      <span className="w-24 text-right text-xs tabular-nums">
                        {s.persen >= 90 ? '✓' : '⚠️'} {angka(s.persen)}% sesuai
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-stone-400">Terima barang pakai "Ambil dari Surat Permintaan" supaya ketepatannya terukur.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
