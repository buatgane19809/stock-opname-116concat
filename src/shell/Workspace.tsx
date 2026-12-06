// Ruang kerja di dalam modul: menu samping (layar lebar), bilah atas, isi tampilan, tab bawah (HP),
// lembar Aksi cepat (+), lembar Menu, dan bilah "Kirim hasil".
import PenahanGalat from './PenahanGalat'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { pergi } from '../lib/rute'
import { kirimAntreanModul, useJumlahAntreanModul } from '../modul/antrean'
import { Ikon } from '../modul/ikon'
import { buatKonteksModul, jeda, Lingkup, setAktif, toast } from '../modul/konteks'
import { emit, peringatan } from '../modul/peristiwa'
import { useDaftarModul, type Modul, type TabItem } from '../modul/registri'
import KananAtas from './KananAtas'
import { styleDariTeks } from './PortalDepan'
import { Lembar, Logo, useBrand, useTahanAnimasi } from './umum'

export default function Workspace({ m, halaman }: { m: Modul; halaman: string }) {
  const b = useBrand()
  const [aksi, setAksi] = useState(false)
  const [menu, setMenu] = useState(false)
  const id = halaman in m.tampilan ? halaman : m.beranda
  const t = m.tampilan[id]
  const ke = (h: string) => pergi(m.id, h)
  useTahanAnimasi(m.id + '/' + id)

  // daur hidup modul (saatBuka / saatTutup) dengan pembersihan otomatis
  const lingkup = useRef<Lingkup | null>(null)
  const ctx = useMemo(() => {
    lingkup.current = new Lingkup()
    return buatKonteksModul(m.id, lingkup.current)
  }, [m.id])
  useEffect(() => {
    const l = lingkup.current!
    // tunggu tampilan HTML terpasang dulu
    const t0 = setTimeout(() => {
      if (m.def.saatBuka) {
        try {
          l.tambah(m.def.saatBuka(ctx))
        } catch (e) {
          peringatan(`saatBuka modul "${m.id}" galat:`, e)
        }
      }
    })
    emit('modul:buka', { modul: m.id, tampilan: id })
    return () => {
      clearTimeout(t0)
      try {
        m.def.saatTutup?.(ctx)
      } catch (e) {
        peringatan(`saatTutup modul "${m.id}" galat:`, e)
      }
      l.bersihkan()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.id, ctx])

  useEffect(() => {
    setAktif(m.id, id)
    scrollTo({ top: 0 })
  }, [m.id, id])

  // bilah atas berubah jadi kaca saat halaman di-scroll
  const [sc, setSc] = useState(false)
  useEffect(() => {
    let raf = 0
    const f = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setSc(scrollY > 8))
    }
    addEventListener('scroll', f, { passive: true })
    return () => {
      removeEventListener('scroll', f)
      cancelAnimationFrame(raf)
    }
  }, [])

  const cari = useMemo(() => jeda((kata: string) => emit('cari', { kata, modul: m.id }), 250), [m.id])

  return (
    <div className="ws">
      <div className="blob b1" />
      <div className="blob b2" />
      <Samping m={m} aktif={id} />
      <div className="main">
        <header className={`top ${sc ? 'sc' : ''}`}>
          <span className="st">{t?.judul ?? m.nama}</span>
          <label className="srch">
            <Ikon n="search" />
            <input placeholder="Cari barang, SKU, dokumen" onChange={(e) => cari(e.target.value)} aria-label="Cari" />
          </label>
          <span className="tb-sp" />
          <KananAtas />
        </header>
        <main className="content">
          {t?.komponen ? (
            <section className="view on" data-view={`${m.id}:${id}`} key={id}>
              <PenahanGalat nama={`Halaman ${m.id}/${id}`} kunci={id}>
                <Suspense fallback={<Memuat />}>
                  <t.komponen ke={ke} />
                </Suspense>
              </PenahanGalat>
            </section>
          ) : (
            <PenahanGalat nama={`Modul ${m.id}`} kunci={id}>
              <TampilanKomunitas m={m} aktif={id} ctx={ctx} />
            </PenahanGalat>
          )}
        </main>
      </div>
      {m.tombolKirim && <BilahKirim />}
      <TabBar m={m} aktif={id} onAksi={() => setAksi(true)} onMenu={() => setMenu(true)} />
      <Lembar buka={aksi} onTutup={() => setAksi(false)} judul="Aksi cepat">
        <div className="aksi-grid">
          {(m.aksi.length ? m.aksi : m.menu).map(([v, label, ikon, warna]) => (
            <button
              key={v + label}
              className="aksi"
              onClick={() => {
                setAksi(false)
                if (v === 'opname' && label.startsWith('Pindai')) sessionStorage.setItem('bukaPindai', '1')
                ke(v)
              }}
            >
              <span className="ic" style={{ background: warna }}>
                <Ikon n={ikon} />
              </span>
              {label}
            </button>
          ))}
        </div>
      </Lembar>
      <Lembar buka={menu} onTutup={() => setMenu(false)} judul={b.name}>
        {m.nav.map(([judul, items]) => (
          <div key={judul}>
            <div className="gh">{judul.toUpperCase()}</div>
            <div className="list">
              {items
                .filter((x) => x[3] !== 'slot')
                .map(([v, label, ikon]) => (
                  <button
                    key={v}
                    className="li"
                    onClick={() => {
                      setMenu(false)
                      ke(v)
                    }}
                  >
                    <span className="ic" style={{ background: 'var(--brand)' }}>
                      <Ikon n={ikon} />
                    </span>
                    <span className="tx">
                      <b>{label}</b>
                    </span>
                    <Ikon n="chev" className="chev" />
                  </button>
                ))}
            </div>
          </div>
        ))}
        <div className="gh">PORTAL</div>
        <div className="list">
          <button
            className="li"
            onClick={() => {
              setMenu(false)
              pergi('portal')
            }}
          >
            <span className="ic" style={{ background: '#8E8E93' }}>
              <Ikon n="grid" />
            </span>
            <span className="tx">
              <b>Ganti modul</b>
            </span>
            <Ikon n="chev" className="chev" />
          </button>
        </div>
      </Lembar>
    </div>
  )
}

function Memuat() {
  return (
    <div style={{ paddingTop: 8 }}>
      <div className="skel" style={{ height: 30, width: '40%' }} />
      <div className="skel" style={{ width: '70%' }} />
      <div className="skel" style={{ height: 120, marginTop: 16 }} />
    </div>
  )
}

function Samping({ m, aktif }: { m: Modul; aktif: string }) {
  const b = useBrand()
  const { pendingCount } = useApp()
  const antreModul = useJumlahAntreanModul()
  const semua = useDaftarModul()
  const [pilihModul, setPilihModul] = useState(false)
  return (
    <aside className="side glass">
      <div className="brandrow">
        <Logo />
        <span className="bname">{b.name}</span>
      </div>
      <button className="switch" onClick={() => setPilihModul((x) => !x)} title="Ganti modul">
        <span className={`mi ${m.gaya.kelas}`} style={m.gaya.style ? styleDariTeks(m.gaya.style) : undefined}>
          <Ikon n={m.ikon} size={16} />
        </span>
        <span>
          <b>{m.nama}</b>
          <small>Ganti modul</small>
        </span>
        <Ikon n="updown" className="ud" />
      </button>
      {pilihModul && (
        <div className="list" style={{ marginBottom: 12 }}>
          {semua.map((x) => (
            <button key={x.id} className="li" onClick={() => pergi(x.id, x.beranda)} style={{ minHeight: 44 }}>
              <span className="tx" style={{ padding: '8px 0' }}>
                <b style={{ fontSize: 13 }}>{x.nama}</b>
              </span>
              {x.id === m.id && <Ikon n="check" size={14} />}
            </button>
          ))}
          <button className="li" onClick={() => pergi('portal')} style={{ minHeight: 44 }}>
            <span className="tx" style={{ padding: '8px 0' }}>
              <b style={{ fontSize: 13 }}>Kembali ke portal</b>
            </span>
          </button>
        </div>
      )}
      {m.nav.map(([judul, items]) => (
        <div key={judul}>
          <div className="sec">{judul}</div>
          {items.map(([v, label, ikon, opsi]) => (
            <button key={v + label} className={`nav ${v === aktif ? 'on' : ''} ${opsi === 'slot' ? 'slot' : ''}`} onClick={() => opsi !== 'slot' && pergi(m.id, v)}>
              <Ikon n={ikon} />
              {label}
              {opsi === 'q' && pendingCount + antreModul > 0 && <span className="tg">{pendingCount + antreModul}</span>}
              {opsi === 'slot' && <span className="tg">Kosong</span>}
            </button>
          ))}
        </div>
      ))}
      <div className="promo">
        <span className="badge">Gratis</span>
        <p>Butuh modul lain?</p>
        <small>Pasang modul buatan komunitas lewat berkas pengaturan modul.</small>
        <div className="row-h">
          <span className="tiny">Sumber terbuka</span>
          <button className="btn" style={{ height: 28, fontSize: 12 }} onClick={() => pergi('portal')}>
            Lihat
          </button>
        </div>
      </div>
    </aside>
  )
}

function TabBar({ m, aktif, onAksi, onMenu }: { m: Modul; aktif: string; onAksi: () => void; onMenu: () => void }) {
  const klik = ([v]: TabItem) => {
    if (v === 'portal') pergi('portal')
    else if (v === 'menu') onMenu()
    else if (v === 'tambah') onAksi()
    else if (v === 'scan') {
      sessionStorage.setItem('bukaPindai', '1')
      pergi(m.id, 'opname')
    } else pergi(m.id, v)
  }
  return (
    <nav className="tabbar glass" aria-label="Menu bawah">
      {m.tab.map((t) =>
        t[0] === 'tambah' ? (
          <button key="tambah" className="tab fab" onClick={() => klik(t)} aria-label="Aksi cepat">
            <Ikon n="plus" />
          </button>
        ) : (
          <button key={t[0]} className={`tab ${t[0] === aktif ? 'on' : ''}`} onClick={() => klik(t)}>
            <Ikon n={t[2] ?? (t[0] === 'menu' ? 'dots' : t[0] === 'portal' ? 'grid' : 'doc')} />
            {t[1] ?? (t[0] === 'menu' ? 'Menu' : t[0] === 'portal' ? 'Portal' : t[0])}
          </button>
        ),
      )}
    </nav>
  )
}

/** Bilah "Kirim hasil": mengirim antrean Persediaan + antrean modul komunitas sekaligus. */
function BilahKirim() {
  const { pendingCount, syncing, syncAll, online } = useApp()
  const antreModul = useJumlahAntreanModul()
  const total = pendingCount + antreModul
  const [kirimModul, setKirimModul] = useState(false)
  if (!total) return null
  const kirim = async () => {
    if (pendingCount) await syncAll()
    if (antreModul) {
      setKirimModul(true)
      const r = await kirimAntreanModul((id) => buatKonteksModul(id, new Lingkup()))
      setKirimModul(false)
      if (r.gagal.length) toast(`Pengiriman ${r.gagal.join(', ')} gagal. Coba lagi nanti.`)
      else if (r.terkirim) toast(`${r.terkirim} data modul terkirim.`)
    }
  }
  const sibuk = syncing || kirimModul
  return (
    <button className="syncbar show" onClick={kirim} disabled={sibuk} aria-label="Kirim hasil">
      <Ikon n="sync" className={sibuk ? 'animate-spin' : ''} />
      {sibuk ? 'Mengirim…' : 'Kirim hasil'}
      {!online && !sibuk && <span style={{ fontSize: 11, opacity: 0.7 }}>tanpa internet</span>}
      <span className="n">{total}</span>
    </button>
  )
}

/** Tampilan modul komunitas: semua <section> dipasang sekali (html dimasukkan sekali),
 *  yang tidak aktif disembunyikan. render() dipanggil setiap kali tampilan dibuka. */
function TampilanKomunitas({ m, aktif, ctx }: { m: Modul; aktif: string; ctx: ReturnType<typeof buatKonteksModul> }) {
  const wadah = useRef<HTMLDivElement>(null)
  const [galat, setGalat] = useState(false)
  const [n, setN] = useState(0)

  // pasang HTML statis + tombol data-go / data-toast / data-portal (sekali per modul)
  useEffect(() => {
    const w = wadah.current
    if (!w) return
    for (const [k, t] of Object.entries(m.tampilan)) {
      const el = w.querySelector<HTMLElement>(`[data-view="${m.id}:${k}"]`)
      if (el && t.html && !el.dataset.terpasang) {
        el.innerHTML = t.html
        el.dataset.terpasang = '1'
      }
    }
    const klik = (e: Event) => {
      const x = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-toast],[data-portal]')
      if (!x) return
      if (x.dataset.go) pergi(m.id, x.dataset.go)
      if (x.dataset.toast) toast(x.dataset.toast)
      if (x.dataset.portal !== undefined) pergi('portal')
    }
    w.addEventListener('click', klik)
    return () => w.removeEventListener('click', klik)
  }, [m])

  useEffect(() => {
    const el = wadah.current?.querySelector<HTMLElement>(`[data-view="${m.id}:${aktif}"]`)
    const t = m.tampilan[aktif]
    if (!el || !t) return
    setGalat(false)
    if (t.render) {
      const gagal = (e: unknown) => {
        peringatan(`Tampilan "${m.id}:${aktif}" gagal:`, e)
        setGalat(true)
      }
      try {
        const r = t.render(el, ctx)
        if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).catch(gagal)
      } catch (e) {
        gagal(e)
      }
    }
    emit('tampilan:tampil', { modul: m.id, tampilan: aktif, el })
  }, [m, aktif, ctx, n])

  return (
    <div ref={wadah}>
      {Object.keys(m.tampilan).map((k) => (
        <section key={k} className={`view ${k === aktif ? 'on' : ''}`} hidden={k !== aktif} data-view={`${m.id}:${k}`} />
      ))}
      {galat && (
        <div className="card" style={{ marginTop: 12 }}>
          <p>Tampilan ini gagal dimuat.</p>
          <button className="btn" style={{ marginTop: 8 }} onClick={() => setN((x) => x + 1)}>
            Coba lagi
          </button>
        </div>
      )}
    </div>
  )
}
