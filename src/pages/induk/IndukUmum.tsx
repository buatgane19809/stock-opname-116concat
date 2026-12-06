// Halaman Data Induk yang dipakai bersama: Daftar Barang, Petugas, Pemasok.
// Daftar + cari + saring Aktif, form tambah/ubah di lembar bawah, tombol Aktif langsung di daftar.
// Tidak ada tombol hapus: data induk hanya dinonaktifkan.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import JudulHalaman from '../../components/JudulHalaman'
import { toast } from '../../modul/konteks'
import { Ikon } from '../../modul/ikon'
import { on } from '../../modul/peristiwa'
import { Lembar } from '../../shell/umum'
import { gabung, kunciDari, muatInduk, simpanInduk, useVersiInduk, type BarisInduk, type JenisInduk } from '../../lib/induk'
import { useApp } from '../../lib/app'

export interface Kolom {
  f: string
  label: string
  tipe?: 'teks' | 'angka' | 'pin' | 'wa'
  wajib?: boolean
  ph?: string
  bagian?: string
  /** Hanya tampil saat menambah data baru. */
  hanyaBaru?: boolean
}

export interface Tampil {
  judul: string
  sub: string
  kanan?: ReactNode
}

interface Props {
  jenis: JenisInduk
  judul: string
  lead: string
  namaSatu: string
  kolom: Kolom[]
  tampil: (r: BarisInduk) => Tampil
  ikon: Parameters<typeof Ikon>[0]['n']
  warnaIkon?: string
  tombolTambahan?: ReactNode
  catatanForm?: ReactNode
  /** Isi otomatis dari kunci (mis. nama barang dari barcode). */
  isiDariKunci?: { label: string; bisa: (kunci: string) => boolean; cari: (kunci: string) => Promise<Record<string, string | undefined> | null> }
}

type Saring = 'aktif' | 'nonaktif' | 'semua'

export default function IndukUmum(p: Props) {
  const { online } = useApp()
  const [dasar, setDasar] = useState<BarisInduk[] | null>(null)
  const [dariHp, setDariHp] = useState(false)
  const [galat, setGalat] = useState('')
  const [memuat, setMemuat] = useState(false)
  const [cari, setCari] = useState('')
  const [saring, setSaring] = useState<Saring>('aktif')
  const [form, setForm] = useState<BarisInduk | null>(null)
  const [baru, setBaru] = useState(false)
  const versi = useVersiInduk()

  const muat = useCallback(async () => {
    setMemuat(true)
    setGalat('')
    try {
      const r = await muatInduk(p.jenis)
      setDasar(r.data)
      setDariHp(r.dariHp)
    } catch (e) {
      setGalat((e as Error).message)
    } finally {
      setMemuat(false)
    }
  }, [p.jenis])

  useEffect(() => {
    void muat()
  }, [muat])
  // Setelah "Kirim hasil", muat ulang supaya angka & status terbaru tampil.
  useEffect(() => on('induk:terkirim', () => void muat()), [muat])

  const semua = useMemo(() => (dasar ? gabung(p.jenis, dasar) : []), [dasar, p.jenis, versi]) // eslint-disable-line react-hooks/exhaustive-deps
  const tampilList = useMemo(() => {
    const q = cari.trim().toLowerCase()
    return semua
      .filter((r) => (saring === 'semua' ? true : saring === 'aktif' ? r.aktif !== false : r.aktif === false))
      .filter((r) => !q || Object.values(r).some((v) => typeof v === 'string' && v.toLowerCase().includes(q)))
      .sort((a, b) => p.tampil(a).judul.localeCompare(p.tampil(b).judul, 'id'))
  }, [semua, cari, saring, p])
  const jumlahAktif = semua.filter((r) => r.aktif !== false).length

  const ubahAktif = (r: BarisInduk, aktif: boolean) => {
    simpanInduk(p.jenis, { [kunciDariField(p.jenis)]: kunciDari(p.jenis, r), aktif })
    toast(`${p.tampil(r).judul} ${aktif ? 'diaktifkan' : 'dinonaktifkan'}. Tekan Kirim hasil untuk menyimpan ke Sheet.`)
  }

  const bukaBaru = () => {
    setBaru(true)
    setForm({ aktif: true })
  }
  const bukaUbah = (r: BarisInduk) => {
    setBaru(false)
    setForm({ ...r, pin: '', kunciLama: kunciDari(p.jenis, r) })
  }

  return (
    <div className="space-y-4">
      <JudulHalaman
        judul={p.judul}
        lead={p.lead}
        kanan={
          <>
            {p.tombolTambahan}
            <button className="btn brand" onClick={bukaBaru}>
              <Ikon n="plus" size={16} /> Tambah {p.namaSatu}
            </button>
          </>
        }
      />

      <div className="flex gap-2 items-center flex-wrap">
        <label className="flex-1 min-w-[200px] flex items-center gap-2 field" style={{ height: 40 }}>
          <Ikon n="search" size={16} style={{ color: 'var(--ink3)' }} />
          <input className="flex-1 bg-transparent outline-none" placeholder={`Cari ${p.namaSatu}…`} value={cari} onChange={(e) => setCari(e.target.value)} />
        </label>
        {(['aktif', 'nonaktif', 'semua'] as Saring[]).map((s) => (
          <button key={s} className={`fchip ${saring === s ? 'on' : ''}`} onClick={() => setSaring(s)}>
            {s === 'aktif' ? `Aktif (${jumlahAktif})` : s === 'nonaktif' ? `Nonaktif (${semua.length - jumlahAktif})` : 'Semua'}
          </button>
        ))}
        <button className="btn" onClick={() => void muat()} aria-label="Muat ulang" disabled={memuat}>
          <Ikon n="sync" size={16} className={memuat ? 'animate-spin' : ''} />
        </button>
      </div>

      {dariHp && (
        <p className="chip warn">
          <Ikon n="alert" size={13} /> Tanpa internet: ini daftar terakhir yang tersimpan di HP.
        </p>
      )}

      {galat && !dasar ? (
        <div className="card" style={{ padding: 18 }}>
          <b>Daftar belum bisa dimuat</b>
          <p style={{ color: 'var(--ink2)', fontSize: 13, margin: '4px 0 10px' }}>{online ? galat : 'Butuh internet untuk memuat daftar pertama kali.'}</p>
          <button className="btn" onClick={() => void muat()}>Coba lagi</button>
        </div>
      ) : !dasar ? (
        <div className="list">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="li">
              <div className="tx">
                <b style={{ width: 160, height: 12, background: 'var(--card2)', borderRadius: 4 }} />
              </div>
            </div>
          ))}
        </div>
      ) : tampilList.length === 0 ? (
        <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--ink2)' }}>
          {semua.length === 0 ? `Belum ada ${p.namaSatu}. Ketuk "Tambah ${p.namaSatu}".` : 'Tidak ada yang cocok.'}
        </div>
      ) : (
        <div className="list">
          {tampilList.map((r) => {
            const t = p.tampil(r)
            const k = kunciDari(p.jenis, r)
            return (
              <div key={k || t.judul} className="li" style={{ opacity: r.aktif === false ? 0.55 : 1 }}>
                <div className="ic" style={{ background: p.warnaIkon ?? 'var(--brand)' }}>
                  <Ikon n={p.ikon} />
                </div>
                <button className="tx text-left" onClick={() => bukaUbah(r)}>
                  <b>{t.judul}</b>
                  <small>
                    {t.sub}
                    {(r as { _tertunda?: boolean })._tertunda && <span className="chip warn" style={{ marginLeft: 6, padding: '1px 6px' }}>menunggu dikirim</span>}
                  </small>
                </button>
                {t.kanan && <span className="rv hidden sm:block">{t.kanan}</span>}
                <label className="sw" title={r.aktif === false ? 'Nonaktif' : 'Aktif'}>
                  <input type="checkbox" checked={r.aktif !== false} onChange={(e) => ubahAktif(r, e.target.checked)} aria-label={`Aktif ${t.judul}`} />
                  <span />
                </label>
              </div>
            )
          })}
        </div>
      )}
      <p style={{ fontSize: 12, color: 'var(--ink3)' }}>
        Data tidak pernah dihapus. Matikan tombol hijau untuk menonaktifkan; data lama dan laporan tetap aman.
      </p>

      <FormInduk
        buka={!!form}
        baru={baru}
        awal={form}
        semua={semua}
        p={p}
        onTutup={() => setForm(null)}
        onSimpan={(d) => {
          simpanInduk(p.jenis, d)
          setForm(null)
          toast(`${p.namaSatu[0].toUpperCase() + p.namaSatu.slice(1)} disimpan di HP. Tekan Kirim hasil untuk mengirim ke Sheet.`)
        }}
      />
    </div>
  )
}

const kunciDariField = (j: JenisInduk) => (j === 'barang' ? 'sku' : 'nama')

function FormInduk({
  buka,
  baru,
  awal,
  semua,
  p,
  onTutup,
  onSimpan,
}: {
  buka: boolean
  baru: boolean
  awal: BarisInduk | null
  semua: BarisInduk[]
  p: Props
  onTutup: () => void
  onSimpan: (d: BarisInduk) => void
}) {
  const [isi, setIsi] = useState<Record<string, string>>({})
  const [salah, setSalah] = useState('')
  const [mencari, setMencari] = useState(false)
  const pertama = useRef<HTMLInputElement>(null)
  const kf = kunciDariField(p.jenis)

  useEffect(() => {
    if (!awal) return
    const m: Record<string, string> = {}
    for (const k of p.kolom) {
      const v = awal[k.f]
      m[k.f] = v === null || v === undefined ? '' : String(v)
    }
    setIsi(m)
    setSalah('')
    setTimeout(() => pertama.current?.focus(), 250)
  }, [awal, p.kolom])

  const simpan = () => {
    for (const k of p.kolom) {
      const v = (isi[k.f] ?? '').trim()
      if (k.hanyaBaru && !baru) continue
      if (k.wajib && !v) return setSalah(`${k.label} wajib diisi.`)
      if (k.tipe === 'angka' && v && (isNaN(Number(v.replace(',', '.'))) || Number(v.replace(',', '.')) < 0)) return setSalah(`${k.label} harus angka (tanpa titik ribuan).`)
      if (k.tipe === 'pin' && v && !/^\d{4,8}$/.test(v)) return setSalah('PIN harus 4 sampai 8 angka.')
    }
    const kunci = (isi[kf] ?? '').trim()
    const lama = (awal?.kunciLama as string | undefined) ?? ''
    const bentrok = semua.some((r) => kunciDari(p.jenis, r).toUpperCase() === kunci.toUpperCase() && kunciDari(p.jenis, r).toUpperCase() !== lama.toUpperCase())
    if (bentrok) return setSalah(`${p.kolom.find((k) => k.f === kf)?.label} "${kunci}" sudah dipakai.`)
    if (p.jenis === 'petugas' && !baru && lama && lama.toUpperCase() !== kunci.toUpperCase() && !isi.pin)
      return setSalah('Nama petugas diganti: isi juga PIN baru.')

    const d: BarisInduk = { aktif: awal?.aktif !== false }
    for (const k of p.kolom) {
      const v = (isi[k.f] ?? '').trim()
      if (k.tipe === 'pin') {
        if (v) d[k.f] = v
        continue
      }
      if (k.tipe === 'angka') d[k.f] = v === '' ? '' : Number(v.replace(',', '.'))
      else d[k.f] = v
    }
    if (!baru && lama && lama.toUpperCase() !== kunci.toUpperCase()) d.kunciLama = lama
    onSimpan(d)
  }

  const bagian = [...new Set(p.kolom.map((k) => k.bagian ?? ''))]
  return (
    <Lembar buka={buka} onTutup={onTutup} judul={baru ? `Tambah ${p.namaSatu}` : `Ubah ${p.namaSatu}`}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          simpan()
        }}
      >
        {bagian.map((b) => (
          <div key={b || 'utama'}>
            {b && <div className="gh">{b.toUpperCase()}</div>}
            <div className="list" style={{ marginBottom: 10 }}>
              {p.kolom
                .filter((k) => (k.bagian ?? '') === b && !(k.hanyaBaru && !baru))
                .map((k, i) => (
                  <label key={k.f} className="li">
                    <span className="tx" style={{ flex: '0 0 40%' }}>
                      {k.label}
                      {k.wajib && <span style={{ color: 'var(--red)' }}> *</span>}
                    </span>
                    <input
                      ref={i === 0 && !b ? pertama : undefined}
                      value={isi[k.f] ?? ''}
                      onChange={(e) => setIsi((s) => ({ ...s, [k.f]: e.target.value }))}
                      placeholder={k.ph ?? (k.tipe === 'pin' && !baru ? 'kosongkan = tidak diganti' : '')}
                      inputMode={k.tipe === 'angka' ? 'decimal' : k.tipe === 'pin' || k.tipe === 'wa' ? 'numeric' : undefined}
                      type={k.tipe === 'pin' ? 'password' : 'text'}
                      autoComplete="off"
                      style={{ flex: 1 }}
                    />
                  </label>
                ))}
            </div>
          </div>
        ))}
        {p.isiDariKunci && baru && p.isiDariKunci.bisa(isi[kf] ?? '') && (
          <button
            type="button"
            className="btn"
            style={{ marginBottom: 12 }}
            disabled={mencari}
            onClick={async () => {
              setMencari(true)
              const h = await p.isiDariKunci!.cari(isi[kf] ?? '')
              setMencari(false)
              if (!h) return setSalah('Barang tidak ditemukan di internet. Isi namanya sendiri ya.')
              setSalah('')
              setIsi((s) => {
                const n = { ...s }
                for (const [k, val] of Object.entries(h)) if (val && !(s[k] ?? '').trim()) n[k] = val
                return n
              })
            }}
          >
            <Ikon n="search" size={15} /> {mencari ? 'Mencari…' : p.isiDariKunci.label}
          </button>
        )}
        {p.catatanForm && <div style={{ fontSize: 12, color: 'var(--ink2)', margin: '2px 4px 12px' }}>{p.catatanForm}</div>}
        {salah && (
          <p className="chip bad" style={{ marginBottom: 10 }}>
            <Ikon n="alert" size={13} /> {salah}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" className="btn lg flex-1" onClick={onTutup}>Batal</button>
          <button type="submit" className="btn brand lg flex-1">Simpan</button>
        </div>
      </form>
    </Lembar>
  )
}
