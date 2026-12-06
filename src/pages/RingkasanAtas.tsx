// Bagian atas Ringkasan Stok (gaya prototipe): angka utama, penggaris kesehatan stok,
// kartu mesh akurasi & sisa hari stok, opname tertunda, barang kritis, saran pesan.
import { useApp } from '../lib/app'
import type { DashItem, Dashboard } from '../lib/types'
import { Ikon } from '../modul/ikon'

type Go = 'ORDER' | 'SO' | 'KOREKSI'
const PERIODE = [7, 30, 90]
const fmt = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? '–' : n.toLocaleString('id-ID', { maximumFractionDigits: d }))

/** Warna bola produk yang tetap untuk tiap nama barang. */
export function warnaBarang(nama: string): string {
  let h = 0
  for (const c of nama) h = (h * 31 + c.charCodeAt(0)) % 360
  return `hsl(${h} 62% 55%)`
}

export default function RingkasanAtas({
  data,
  hari,
  setHari,
  loading,
  refresh,
  go,
}: {
  data: Dashboard
  hari: number
  setHari: (h: number) => void
  loading: boolean
  refresh: () => void
  go: (t: Go) => void
}) {
  const { syncMaster, toast } = useApp()
  const k = data.kpi
  const items = data.items
  const kritis = items.filter((i) => i.restock === 'SEKARANG' || i.restock === 'SEGERA').sort((a, b) => (a.habisDalam ?? 99) - (b.habisDalam ?? 99))
  const nKritis = items.filter((i) => i.restock === 'SEKARANG').length
  const belum = items.filter((i) => i.statusSO === 'BELUM').length
  const sudah = items.length - belum
  // skor kesehatan: barang aman & cocok saat opname
  const sehat = items.length ? items.filter((i) => i.restock !== 'SEKARANG' && i.statusSO !== 'KURANG').length / items.length : 0
  const delta = k.akurasi !== null && k.akurasiSebelum !== null ? k.akurasi - k.akurasiSebelum : null
  const habis = items.map((i) => i.habisDalam).filter((x): x is number => x !== null).sort((a, b) => a - b)
  const median = habis.length ? habis[Math.floor(habis.length / 2)] : null

  return (
    <div className="dgrid">
      <div className="span2">
        <div className="row-h" style={{ flexWrap: 'wrap' }}>
          <h1 className="h1">Ringkasan Stok</h1>
          <div className="chips print:hidden" style={{ margin: 0 }}>
            {PERIODE.map((p) => (
              <button key={p} className={`fchip ${hari === p ? 'on' : ''}`} onClick={() => setHari(p)}>
                {p} hari
              </button>
            ))}
            <button className="fchip" onClick={refresh} aria-label="Muat ulang">
              <Ikon n="sync" size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        <div className="stats">
          <div className="stat">
            <div className="n thin">{fmt(k.barangAktif)}</div>
            <small>Barang aktif</small>
          </div>
          <div className="stat">
            <div className="n thin">
              {fmt(k.perluRestock + k.segera)}
              {nKritis > 0 && <span className="badge">{nKritis} kritis</span>}
            </div>
            <small>Perlu dipesan</small>
          </div>
          <div className="stat">
            <div className="n thin">
              {fmt(k.akurasi, 1)}
              {k.akurasi !== null && <span style={{ fontSize: 18, marginTop: 6 }}>%</span>}
            </div>
            <small>Akurasi opname</small>
          </div>
          <div className="stat">
            <div className="n thin">{fmt(k.masukTrx + k.keluarTrx)}</div>
            <small>Dokumen {hari} hari</small>
          </div>
        </div>
        <div className="ruler">
          <span className="knob" style={{ left: `${Math.min(88, Math.max(12, sehat * 100))}%` }}>
            <Ikon n="trend" size={13} style={delta !== null && delta < 0 ? { transform: 'scaleY(-1)' } : undefined} />
            {delta === null ? `${Math.round(sehat * 100)}% sehat` : delta >= 0 ? 'Stok membaik' : 'Stok memburuk'}
          </span>
        </div>
        <div className="row-h tiny">
          <span>Kritis</span>
          <span>Perhatian</span>
          <span>Sehat</span>
        </div>
      </div>

      <div className="tiles side-col print:hidden">
        <div className="card tile">
          <div>
            <b style={{ fontWeight: 500, fontSize: 13 }}>Perbarui Daftar Barang</b>
            <p className="tiny" style={{ marginTop: 4 }}>
              Ambil data terbaru dari Google Sheet
            </p>
          </div>
          <button
            className="plus"
            aria-label="Perbarui daftar barang"
            onClick={async () => {
              if (await syncMaster()) toast('Daftar barang sudah terbaru.')
              refresh()
            }}
          >
            <Ikon n="plus" size={14} />
          </button>
        </div>
        <div
          className="mesh g-pink tile"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            sessionStorage.setItem('bukaPindai', '1')
            go('SO')
          }}
        >
          <span className="plus">
            <Ikon n="scan" size={14} />
          </span>
          <b style={{ fontWeight: 500, fontSize: 13, color: '#7a1238' }}>Pindai barang</b>
        </div>
      </div>

      <div className="mesh g-green bigmesh">
        <span className="lbl">Akurasi Opname</span>
        <div className="n">{k.akurasi === null ? '–' : Math.round(k.akurasi)}</div>
        <small>{k.akurasi === null ? 'belum ada opname' : 'dari 100 barang cocok'}</small>
      </div>
      <div className="mesh g-sun bigmesh">
        <span className="lbl">Rata-rata Stok Tersisa</span>
        <div className="n">{median === null ? '–' : Math.round(median)}</div>
        <small>{median === null ? 'butuh 2x opname' : 'hari sebelum habis'}</small>
      </div>
      <div className="card side-col">
        <div className="row-h">
          <span className="ttl">Opname tertunda</span>
          <button className="ibtn print:hidden" style={{ width: 26, height: 26 }} onClick={() => go('SO')} aria-label="Buka opname">
            <Ikon n="ne" size={13} />
          </button>
        </div>
        <p className="tiny" style={{ marginTop: 4 }}>
          Barang yang belum pernah dihitung fisiknya
        </p>
        <div className="gauge">
          <span className="n">{belum}</span>
          <div className="track">
            <i style={{ width: `${items.length ? (sudah / items.length) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="row-h tiny" style={{ marginTop: 8 }}>
          <span>
            {sudah} dari {items.length} sudah dihitung
          </span>
          <span>{belum} belum</span>
        </div>
      </div>

      <div className="span2">
        <div className="row-h" style={{ margin: '8px 0 10px' }}>
          <div>
            <div className="ttl">Barang Kritis</div>
            <p className="tiny">Yang paling cepat habis</p>
          </div>
          <button className="btn print:hidden" onClick={() => go('ORDER')}>
            Lihat semua
          </button>
        </div>
        <div className="mini">
          {kritis.slice(0, 3).map((i) => (
            <KartuKritis key={i.sku + i.nama} i={i} />
          ))}
          {kritis.length < 3 && (
            <div className="card mc">
              <div className="top2">
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)' }} />
                Selisih opname
              </div>
              <span className="chip" style={{ alignSelf: 'flex-start', marginTop: 8 }}>
                {k.selisihKurang + k.selisihLebih} barang
              </span>
              <div className="v">
                {sudah}
                <small>/ {items.length} sudah dihitung</small>
              </div>
              <div className="ticks" />
            </div>
          )}
        </div>
      </div>
      <div className="side-col">
        <div className="row-h" style={{ margin: '8px 0 10px' }}>
          <div>
            <div className="ttl">Saran Pesan</div>
            <p className="tiny">Prediksi restock</p>
          </div>
          <button className="btn print:hidden" onClick={() => go('ORDER')}>
            Buat
          </button>
        </div>
        <div className="tiles">
          {kritis.slice(0, 2).map((i, n) => (
            <div key={i.sku + i.nama} className="card prodc">
              {n === 0 && <span className="badge">{i.restock === 'SEKARANG' ? 'Sekarang' : 'Segera'}</span>}
              <div className="orb" style={{ '--c': warnaBarang(i.nama) } as React.CSSProperties} />
              <span className="tiny">{i.sku || i.kategori || '-'}</span>
              <b>{i.nama}</b>
              <div className="pr">
                {fmt(i.saranQty)} {i.satuan}
              </div>
            </div>
          ))}
          {kritis.length === 0 && (
            <div className="card prodc" style={{ gridColumn: 'span 2' }}>
              <div className="orb" style={{ '--c': '#34C759' } as React.CSSProperties} />
              <b>Semua stok aman</b>
              <p className="tiny">Tidak ada yang perlu dipesan.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function KartuKritis({ i }: { i: DashItem }) {
  const sekarang = i.restock === 'SEKARANG'
  return (
    <div className="card mc">
      <div className="top2">
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: sekarang ? 'var(--red)' : 'var(--orange)' }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.nama}</span>
      </div>
      <span className={`chip ${sekarang ? 'bad' : 'warn'}`} style={{ alignSelf: 'flex-start', marginTop: 8 }}>
        {sekarang ? 'Pesan sekarang' : 'Segera'}
      </span>
      <div className="v">
        {fmt(i.stokKini ?? i.stokSistem)}
        <small>
          {i.satuan}
          {i.habisDalam !== null ? ` · habis ±${fmt(i.habisDalam)} hr` : ''}
        </small>
      </div>
      <div className="ticks" />
    </div>
  )
}
