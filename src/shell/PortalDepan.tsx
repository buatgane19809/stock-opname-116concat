import PenahanGalat from './PenahanGalat'
// Halaman depan: "Halo <nama>, mau buka modul apa?" + kartu modul + Info Cepat.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { pergi } from '../lib/rute'
import { useJumlahAntreanModul } from '../modul/antrean'
import { Ikon } from '../modul/ikon'
import { ambilJSON, toast, Lingkup } from '../modul/konteks'
import { peringatan } from '../modul/peristiwa'
import { pastikanDimuat, useDaftarModul, useDaftarWidget, type Modul, type WidgetDef } from '../modul/registri'
import KananAtas from './KananAtas'
import { Lembar, Logo, useBrand, useTahanAnimasi } from './umum'

export default function PortalDepan() {
  const { session, online, pendingCount } = useApp()
  const b = useBrand()
  const modul = useDaftarModul()
  const widget = useDaftarWidget()
  const antreModul = useJumlahAntreanModul()
  const [caraPasang, setCaraPasang] = useState(false)
  useTahanAnimasi('portal')
  const tgl = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const namaDepan = (session?.nama ?? '').split(/\s+/)[0]
  const namaTampil = namaDepan ? namaDepan[0].toUpperCase() + namaDepan.slice(1).toLowerCase() : ''

  return (
    <section id="portal">
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <header className="p-top">
        <Logo />
        <span className="bname">{b.name}</span>
        <span className="sp" />
        <KananAtas />
      </header>
      <main className="p-main">
        <div className="p-kick">
          <span className="live" style={online ? undefined : { background: 'var(--ink3)', animation: 'none', boxShadow: 'none' }} />
          <span>{tgl}</span>
        </div>
        <h1 className="p-title">
          Halo {namaTampil},<br />
          <b>mau buka modul apa?</b>
        </h1>
        <p className="p-sub">
          Satu portal untuk operasional {b.name}. Pilih modul untuk mulai bekerja. Data tersimpan di Google Sheet milikmu sendiri.
        </p>
        <div className="p-grid">
          {modul.map((m) => (
            <KartuModul key={m.id} m={m} />
          ))}
          <div className="pm add" onClick={() => setCaraPasang(true)}>
            <div className="vis">
              <span className="gi">
                <Ikon n="plus" />
              </span>
              <span>Modul lainnya</span>
            </div>
            <div className="body">
              <h3>Tambah modul</h3>
              <p>Keuangan, produksi, atau apa pun. Pasang lewat berkas pengaturan modul.</p>
              <div className="act">
                <span className="tiny">Tempat masih kosong</span>
                <button className="btn">Cara pasang</button>
              </div>
            </div>
          </div>
        </div>

        <div className="p-sec">
          <h2>Info Cepat</h2>
          <span className="tiny">Sumber data terbuka: Open-Meteo · Nager.Date · Frankfurter</span>
        </div>
        <div className="wgrid">
          {widget.map((w) => (
            <KartuWidget key={w.id} w={w} />
          ))}
        </div>

        <div className="p-foot">
          <span className={`chip ${online ? 'ok' : 'warn'}`}>● {online ? 'Terhubung' : 'Tanpa internet'}</span>
          <span className="chip">Google Sheet terhubung</span>
          <span className="chip">Antrean kirim {pendingCount + antreModul}</span>
          <span className="tiny" style={{ marginLeft: 'auto' }}>
            Sumber terbuka · gratis dipakai &amp; dikembangkan
          </span>
        </div>
      </main>
      <CaraPasang buka={caraPasang} onTutup={() => setCaraPasang(false)} />
    </section>
  )
}

function angkaModul(m: Modul): [string | number, string] {
  const a = m.def.angka
  try {
    if (typeof a === 'function') return a()
    if (Array.isArray(a)) return a
  } catch (e) {
    peringatan(`angka() modul "${m.id}" galat:`, e)
  }
  return [m.status === 'Kerangka' ? '0' : 'Siap', m.status === 'Kerangka' ? 'kerangka siap' : 'ketuk untuk membuka']
}

function KartuModul({ m }: { m: Modul }) {
  const [n, label] = angkaModul(m)
  const buka = async () => {
    const siap = await pastikanDimuat(m.id)
    if (!siap) return toast(`Modul ${m.nama} gagal dimuat.`)
    pergi(m.id, siap.beranda)
  }
  return (
    <div className="pm glass" onClick={buka} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && buka()}>
      <div className={`${m.gaya.kelas} vis`} style={m.gaya.style ? styleDariTeks(m.gaya.style) : undefined}>
        <div className="row-h">
          <span className="gi">
            <Ikon n={m.ikon} />
          </span>
          <span className="badge" style={m.status === 'Aktif' ? { background: '#fff' } : undefined}>
            {m.status}
          </span>
        </div>
        <div className="big">
          {n}
          <small>{label}</small>
        </div>
      </div>
      <div className="body">
        <h3>{m.nama}</h3>
        <p>{m.ket}</p>
        <div className="act">
          <span className="tiny">{m.label}</span>
          {m.status === 'Kerangka' ? (
            <button className="btn">
              Lihat kerangka <Ikon n="arrow" size={14} />
            </button>
          ) : (
            <button className="btn dark-b">
              Masuk <Ikon n="arrow" size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** "--g:...;color:red" -> objek style React (untuk gradasi modul komunitas). */
export function styleDariTeks(s: string): React.CSSProperties {
  const o: Record<string, string> = {}
  for (const bagian of s.split(/;(?![^(]*\))/)) {
    const i = bagian.indexOf(':')
    if (i > 0) o[bagian.slice(0, i).trim()] = bagian.slice(i + 1).trim()
  }
  return o as React.CSSProperties
}

/** Kartu widget: dimuat malas saat terlihat di layar. Widget komunitas memakai muat(el, ctx). */
function KartuWidget({ w }: { w: WidgetDef }) {
  const ref = useRef<HTMLDivElement>(null)
  const [terlihat, setTerlihat] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          setTerlihat(true)
          io.disconnect()
        }
      },
      { rootMargin: '120px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const Komp = w.komponen
  return (
    <div ref={ref} id={w.id} className={w.kelas ?? 'card wcard glass'}>
      {terlihat && (
        <PenahanGalat nama={`Widget ${w.id}`} pengganti={<div className="wsub">{w.judul ?? 'Widget'} sedang tidak tersedia</div>}>
          {Komp ? <Komp /> : <WidgetKomunitas w={w} />}
        </PenahanGalat>
      )}
    </div>
  )
}

function WidgetKomunitas({ w }: { w: WidgetDef }) {
  const ref = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el || !w.muat) return
    const lingkup = new Lingkup()
    const kerangka = (k = 3) => Array.from({ length: k }, (_, i) => `<div class="skel" style="width:${90 - i * 15}%"></div>`).join('')
    const ctx = {
      el,
      widget: w.id,
      kerangka,
      gagal: (s: string) => {
        el.insertAdjacentHTML('beforeend', `<p class="wsub">Tidak bisa memuat data ${s}.</p>`)
      },
      muatUlang: () => setN((x) => x + 1),
      toast,
      ambilJSON,
    }
    const jalan = (fn: NonNullable<typeof w.muat>) => {
      try {
        const r = fn(el, ctx)
        if (r && typeof (r as Promise<unknown>).then === 'function')
          (r as Promise<unknown>).then((x) => lingkup.tambah(x)).catch((e) => peringatan(`Widget "${w.id}" galat:`, e))
        else lingkup.tambah(r)
      } catch (e) {
        peringatan(`Widget "${w.id}" galat:`, e)
      }
    }
    jalan(w.muat)
    if (w.interval) {
      const t = setInterval(() => jalan(w.perbarui ?? w.muat!), w.interval)
      lingkup.tambah(() => clearInterval(t))
    }
    return () => lingkup.bersihkan()
  }, [w, n])
  return <div ref={ref} style={{ display: 'contents' }} />
}

function CaraPasang({ buka, onTutup }: { buka: boolean; onTutup: () => void }) {
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Cara pasang modul tambahan">
      <ol className="list" style={{ listStyle: 'none' }}>
        {[
          ['1', 'Salin folder modul ke public/modul/ di kode aplikasimu (GitHub).'],
          ['2', 'Tambahkan isinya ke berkas public/modul/modul.json.'],
          ['3', 'Simpan. Vercel otomatis memperbarui aplikasi, lalu kartu modul baru muncul di sini.'],
        ].map(([n, t]) => (
          <li key={n} className="li">
            <span className="ic" style={{ background: 'var(--brand)' }}>
              {n}
            </span>
            <span className="tx">
              <small style={{ fontSize: 13, color: 'var(--ink)' }}>{t}</small>
            </span>
          </li>
        ))}
      </ol>
      <p className="gf">
        Panduan lengkap untuk pembuat modul ada di berkas <b>docs/PANDUAN-MODUL.md</b>. Demi keamanan, modul hanya bisa dimuat dari alamat aplikasimu sendiri.
      </p>
    </Lembar>
  )
}
