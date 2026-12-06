// Database & Migrasi:
// 1) Periksa & siapkan database (buat tab / judul kolom yang belum ada, tidak menghapus apa pun)
// 2) Kunci Sheet dari edit manual (mode peringatan)
// 3) Migrasi dari file CSV: pilih file -> cocokkan kolom -> pratinjau -> impor (cadangan dibuat dulu)
// 4) Migrasi dengan bantuan AI: salin prompt
import { useEffect, useMemo, useState } from 'react'
import JudulHalaman from '../../components/JudulHalaman'
import { api } from '../../lib/api'
import { useApp } from '../../lib/app'
import { angkaLonggar, bacaCsv } from '../../lib/csv'
import { muatInduk, type JenisInduk, type LaporanInduk } from '../../lib/induk'
import { Ikon } from '../../modul/ikon'
import { toast } from '../../modul/konteks'
import promptMd from '../../../docs/PROMPT-MIGRASI-AI.md?raw'

const PROMPT_AI = (promptMd.match(/```text\n([\s\S]*?)```/)?.[1] ?? promptMd).trim()

interface Target {
  f: string
  label: string
  angka?: boolean
  wajib?: boolean
  /** Judul kolom di file lama yang dianggap sama. */
  mirip: string[]
}

const TARGET: Record<JenisInduk, Target[]> = {
  barang: [
    { f: 'sku', label: 'Kode barang (SKU)', wajib: true, mirip: ['sku', 'kode', 'kode barang', 'barcode', 'id barang', 'kode_barang'] },
    { f: 'nama', label: 'Nama barang', wajib: true, mirip: ['nama', 'nama barang', 'nama_barang', 'produk', 'item', 'barang'] },
    { f: 'satuan', label: 'Satuan', wajib: true, mirip: ['satuan', 'unit', 'uom'] },
    { f: 'kategori', label: 'Kategori', mirip: ['kategori', 'category', 'jenis', 'kelompok'] },
    { f: 'stokAwal', label: 'Stok awal', angka: true, mirip: ['stok', 'stok awal', 'stok_awal', 'stock', 'qty', 'jumlah', 'sisa'] },
    { f: 'min', label: 'Batas minimum', angka: true, mirip: ['min', 'minimum', 'batas min', 'batas_min', 'stok minimum'] },
    { f: 'hargaBeli', label: 'Harga beli', angka: true, mirip: ['harga', 'harga beli', 'harga_beli', 'hpp', 'modal', 'harga satuan', 'harga_satuan'] },
    { f: 'satuan2', label: 'Satuan besar 1', mirip: ['satuan_2', 'satuan 2', 'satuan besar'] },
    { f: 'isi2', label: 'Isi satuan besar 1', angka: true, mirip: ['isi_satuan_2', 'isi satuan 2', 'isi'] },
    { f: 'satuan3', label: 'Satuan besar 2', mirip: ['satuan_3', 'satuan 3'] },
    { f: 'isi3', label: 'Isi satuan besar 2', angka: true, mirip: ['isi_satuan_3', 'isi satuan 3'] },
    { f: 'aktif', label: 'Aktif (YA/TIDAK)', mirip: ['aktif', 'status', 'active'] },
  ],
  petugas: [
    { f: 'nama', label: 'Nama', wajib: true, mirip: ['nama', 'name', 'petugas', 'karyawan'] },
    { f: 'pin', label: 'PIN', wajib: true, mirip: ['pin', 'password', 'kode'] },
    { f: 'aktif', label: 'Aktif (YA/TIDAK)', mirip: ['aktif', 'status'] },
  ],
  pemasok: [
    { f: 'nama', label: 'Nama pemasok', wajib: true, mirip: ['nama', 'supplier', 'pemasok', 'vendor', 'toko'] },
    { f: 'wa', label: 'No. WhatsApp', mirip: ['wa', 'no_wa', 'no wa', 'whatsapp', 'hp', 'telepon', 'telp', 'no hp'] },
    { f: 'ket', label: 'Keterangan', mirip: ['keterangan', 'ket', 'catatan', 'alamat'] },
    { f: 'aktif', label: 'Aktif (YA/TIDAK)', mirip: ['aktif', 'status'] },
  ],
}

const NAMA_JENIS: Record<JenisInduk, string> = { barang: 'Daftar Barang', petugas: 'Petugas', pemasok: 'Pemasok' }
const norm = (s: string) => s.toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim()

export default function Database() {
  const { session, online } = useApp()
  const token = session?.token ?? ''
  return (
    <div className="space-y-4">
      <JudulHalaman judul="Database & Migrasi" lead="Siapkan Google Sheet, kunci dari edit manual, dan pindahkan data lama ke aplikasi." />
      {!online && (
        <p className="chip warn">
          <Ikon n="alert" size={13} /> Halaman ini butuh internet.
        </p>
      )}
      <div className="dgrid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
        <Siapkan token={token} />
        <Kunci token={token} online={online} />
      </div>
      <Impor token={token} />
      <PromptAi />
    </div>
  )
}

// ---------------------------------------------------------------------------
function Siapkan({ token }: { token: string }) {
  const [laporan, setLaporan] = useState<{ tab: string; status: string; catatan: string }[] | null>(null)
  const [sibuk, setSibuk] = useState<'' | 'cek' | 'siap'>('')
  const jalan = async (coba: boolean) => {
    setSibuk(coba ? 'cek' : 'siap')
    try {
      const r = await api.dbSiapkan(token, coba)
      setLaporan(r.laporan)
      if (!coba) toast(r.berubah ? 'Database sudah disiapkan.' : 'Database sudah lengkap, tidak ada yang diubah.')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSibuk('')
    }
  }
  const perlu = laporan?.some((l) => l.status !== 'sudah benar')
  const warna = (s: string) => (s === 'sudah benar' || s === 'dibuat' || s === 'diperbaiki' ? 'ok' : s === 'perlu dicek' ? 'bad' : 'warn')
  return (
    <section className="card" style={{ padding: 18 }}>
      <h3 className="ttl" style={{ fontSize: 17 }}>1. Periksa & siapkan database</h3>
      <p style={{ color: 'var(--ink2)', fontSize: 13, margin: '4px 0 12px' }}>
        Mengecek semua tab dan judul kolom. Yang belum ada akan dibuat. Data yang sudah ada <b>tidak pernah dihapus atau ditimpa</b>.
      </p>
      <div className="flex gap-2 flex-wrap">
        <button className="btn" onClick={() => void jalan(true)} disabled={!!sibuk || !token}>
          <Ikon n="search" size={15} /> {sibuk === 'cek' ? 'Memeriksa…' : 'Periksa'}
        </button>
        <button className="btn brand" onClick={() => void jalan(false)} disabled={!!sibuk || !token}>
          <Ikon n="check" size={15} /> {sibuk === 'siap' ? 'Menyiapkan…' : 'Periksa & siapkan'}
        </button>
      </div>
      {laporan && (
        <div className="list" style={{ marginTop: 12, boxShadow: '0 0 0 1px var(--line)' }}>
          {laporan.map((l) => (
            <div key={l.tab} className="li">
              <div className="tx">
                <b>{l.tab}</b>
                {l.catatan && <small>{l.catatan}</small>}
              </div>
              <span className={`chip ${warna(l.status)}`}>{l.status}</span>
            </div>
          ))}
        </div>
      )}
      {laporan && perlu === false && <p className="chip ok" style={{ marginTop: 10 }}>Semua tab sudah sesuai template.</p>}
    </section>
  )
}

// ---------------------------------------------------------------------------
function Kunci({ token, online }: { token: string; online: boolean }) {
  const [terkunci, setTerkunci] = useState<boolean | null>(null)
  const [sibuk, setSibuk] = useState(false)
  useEffect(() => {
    if (!token || !online) return
    let hidup = true
    api
      .dbKunci(token, null)
      .then((r) => hidup && setTerkunci(r.terkunci))
      .catch(() => {})
    return () => {
      hidup = false
    }
  }, [token, online])
  const ubah = async (pasang: boolean) => {
    setSibuk(true)
    try {
      const r = await api.dbKunci(token, pasang)
      setTerkunci(r.terkunci)
      toast(r.terkunci ? 'Sheet dikunci. Edit langsung di Sheet akan memunculkan peringatan.' : 'Kunci Sheet dilepas.')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSibuk(false)
    }
  }
  return (
    <section className="card" style={{ padding: 18 }}>
      <h3 className="ttl" style={{ fontSize: 17 }}>2. Kunci Sheet dari edit manual</h3>
      <p style={{ color: 'var(--ink2)', fontSize: 13, margin: '4px 0 12px' }}>
        Kalau aktif, siapa pun yang mengetik langsung di Google Sheet akan mendapat peringatan dulu. Aplikasi tetap bisa menulis seperti biasa. Nyalakan setelah migrasi selesai.
      </p>
      <div className="list" style={{ boxShadow: '0 0 0 1px var(--line)' }}>
        <label className="li">
          <div className="ic" style={{ background: terkunci ? '#34C759' : 'var(--ink3)' }}>
            <Ikon n="lock" />
          </div>
          <div className="tx">
            <b>{terkunci === null ? 'Memeriksa status…' : terkunci ? 'Sheet terkunci' : 'Sheet belum dikunci'}</b>
            <small>Mode peringatan, bukan blokir total</small>
          </div>
          <span className="sw">
            <input type="checkbox" checked={!!terkunci} disabled={sibuk || terkunci === null} onChange={(e) => void ubah(e.target.checked)} aria-label="Kunci Sheet" />
            <span />
          </span>
        </label>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
type Langkah = 'pilih' | 'cocok' | 'pratinjau' | 'selesai'

function Impor({ token }: { token: string }) {
  const [jenis, setJenis] = useState<JenisInduk>(() => {
    const j = sessionStorage.getItem('imporJenis') as JenisInduk | null
    sessionStorage.removeItem('imporJenis')
    return j && TARGET[j] ? j : 'barang'
  })
  const [langkah, setLangkah] = useState<Langkah>('pilih')
  const [namaFile, setNamaFile] = useState('')
  const [judul, setJudul] = useState<string[]>([])
  const [baris, setBaris] = useState<string[][]>([])
  const [peta, setPeta] = useState<Record<string, number>>({})
  const [cek, setCek] = useState<LaporanInduk | null>(null)
  const [hasil, setHasil] = useState<(LaporanInduk & { cadangan?: string }) | null>(null)
  const [sibuk, setSibuk] = useState(false)
  const target = TARGET[jenis]

  const ulang = () => {
    setLangkah('pilih')
    setJudul([])
    setBaris([])
    setPeta({})
    setCek(null)
    setHasil(null)
    setNamaFile('')
  }

  const bacaFile = async (f: File) => {
    if (f.size > 5_000_000) return toast('File terlalu besar (maksimal 5 MB).')
    if (/\.xlsx?$/i.test(f.name)) return toast('Simpan dulu file Excel sebagai CSV (File > Save As > CSV), lalu pilih lagi.')
    const rows = bacaCsv(await f.text())
    if (rows.length < 2) return toast('File kosong atau hanya berisi judul.')
    const [h, ...isi] = rows
    setNamaFile(f.name)
    setJudul(h)
    setBaris(isi)
    // Cocokkan kolom otomatis berdasarkan judul.
    const p: Record<string, number> = {}
    for (const t of target) {
      const i = h.findIndex((x) => t.mirip.includes(norm(x)) || norm(x) === norm(t.f))
      if (i >= 0 && !Object.values(p).includes(i)) p[t.f] = i
    }
    setPeta(p)
    setLangkah('cocok')
  }

  const data = useMemo(() => {
    return baris.map((r) => {
      const o: Record<string, unknown> = {}
      const masalah: string[] = []
      for (const t of target) {
        const i = peta[t.f]
        if (i === undefined) continue
        const v = (r[i] ?? '').trim()
        if (t.angka) {
          const n = angkaLonggar(v)
          if (n === null) masalah.push(`${t.label} bukan angka`)
          else if (n !== '') o[t.f] = n
        } else if (t.f === 'aktif') {
          if (v) o.aktif = !/^(tidak|nonaktif|non aktif|no|n|false|0)$/i.test(v)
        } else if (v) o[t.f] = v
        if (t.wajib && !v) masalah.push(`${t.label} kosong`)
      }
      return { o, masalah }
    })
  }, [baris, peta, target])
  const bersih = data.filter((d) => !d.masalah.length).map((d) => d.o)
  const wajibBelum = target.filter((t) => t.wajib && peta[t.f] === undefined)

  const pratinjau = async () => {
    setSibuk(true)
    try {
      setCek(await api.impor(token, jenis, bersih.slice(0, 2000), true))
      setLangkah('pratinjau')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSibuk(false)
    }
  }

  const impor = async () => {
    setSibuk(true)
    try {
      const r = await api.impor(token, jenis, bersih.slice(0, 2000), false)
      setHasil(r)
      setLangkah('selesai')
      void muatInduk(jenis).catch(() => {})
      toast(`${r.ditambah} ${jenis} berhasil diimpor.`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSibuk(false)
    }
  }

  return (
    <section className="card" style={{ padding: 18 }}>
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h3 className="ttl" style={{ fontSize: 17 }}>3. Migrasi dari file lama (CSV)</h3>
          <p style={{ color: 'var(--ink2)', fontSize: 13, margin: '4px 0 12px' }}>
            Pilih file → cocokkan kolom → lihat pratinjau → impor. Cadangan tab dibuat dulu, dan kode/nama yang sudah ada dilewati (tidak ditimpa).
          </p>
        </div>
        {langkah !== 'pilih' && (
          <button className="btn" onClick={ulang}>
            Mulai ulang
          </button>
        )}
      </div>

      <div className="flex gap-2 flex-wrap" style={{ marginBottom: 12 }}>
        {(Object.keys(TARGET) as JenisInduk[]).map((j) => (
          <button
            key={j}
            className={`fchip ${jenis === j ? 'on' : ''}`}
            disabled={langkah !== 'pilih'}
            onClick={() => setJenis(j)}
          >
            {NAMA_JENIS[j]}
          </button>
        ))}
      </div>

      {langkah === 'pilih' && (
        <label className="block text-center cursor-pointer" style={{ border: '2px dashed var(--line)', borderRadius: 12, padding: '26px 14px' }}>
          <Ikon n="upload" size={26} style={{ color: 'var(--brand)' }} />
          <div style={{ fontWeight: 600, marginTop: 6 }}>Pilih file CSV {NAMA_JENIS[jenis]}</div>
          <div style={{ fontSize: 12, color: 'var(--ink2)', marginTop: 2 }}>Dari Excel / Google Sheet: File → Download / Simpan sebagai → CSV</div>
          <input type="file" accept=".csv,text/csv,.txt,.xls,.xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && void bacaFile(e.target.files[0])} />
        </label>
      )}

      {langkah === 'cocok' && (
        <>
          <p style={{ fontSize: 13, marginBottom: 8 }}>
            <b>{namaFile}</b> · {baris.length} baris. Pilih kolom file yang sesuai untuk setiap isian:
          </p>
          <div className="list form" style={{ boxShadow: '0 0 0 1px var(--line)' }}>
            {target.map((t) => (
              <label key={t.f} className="li">
                <span className="tx" style={{ flex: '0 0 45%' }}>
                  {t.label}
                  {t.wajib && <span style={{ color: 'var(--red)' }}> *</span>}
                </span>
                <select
                  value={peta[t.f] ?? ''}
                  onChange={(e) =>
                    setPeta((p) => {
                      const n = { ...p }
                      if (e.target.value === '') delete n[t.f]
                      else n[t.f] = Number(e.target.value)
                      return n
                    })
                  }
                >
                  <option value="">— tidak dipakai —</option>
                  {judul.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Kolom ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {wajibBelum.length > 0 && (
            <p className="chip bad" style={{ marginTop: 10 }}>
              Belum dicocokkan: {wajibBelum.map((t) => t.label).join(', ')}
            </p>
          )}
          <Tabel data={data.slice(0, 8)} target={target.filter((t) => peta[t.f] !== undefined)} />
          <p style={{ fontSize: 12, color: 'var(--ink2)', margin: '8px 0' }}>
            {bersih.length} baris siap · {data.length - bersih.length} baris bermasalah (tidak ikut diimpor)
            {bersih.length > 2000 && ' · hanya 2000 baris pertama yang diimpor sekali jalan'}
          </p>
          <button className="btn brand lg" disabled={!!wajibBelum.length || !bersih.length || sibuk || !token} onClick={() => void pratinjau()}>
            {sibuk ? 'Memeriksa…' : 'Lanjut ke pratinjau'}
          </button>
        </>
      )}

      {langkah === 'pratinjau' && cek && (
        <>
          <div className="stats" style={{ marginBottom: 10 }}>
            <div className="stat">
              <div className="n">{cek.ditambah}</div>
              <small>akan ditambahkan</small>
            </div>
            <div className="stat">
              <div className="n">{cek.dilewati.length}</div>
              <small>dilewati</small>
            </div>
          </div>
          {cek.dilewati.length > 0 && <Dilewati d={cek.dilewati} />}
          <p style={{ fontSize: 13, color: 'var(--ink2)', margin: '10px 0' }}>
            Sebelum menulis, aplikasi membuat salinan tab <b>Cadangan_TANGGAL</b> di Google Sheet. Data lama tidak diubah.
          </p>
          <div className="flex gap-2">
            <button className="btn lg" onClick={() => setLangkah('cocok')}>
              Kembali
            </button>
            <button className="btn brand lg" disabled={!cek.ditambah || sibuk} onClick={() => void impor()}>
              {sibuk ? 'Mengimpor…' : `Impor ${cek.ditambah} ${jenis}`}
            </button>
          </div>
        </>
      )}

      {langkah === 'selesai' && hasil && (
        <>
          <p className="chip ok" style={{ fontSize: 13 }}>
            <Ikon n="check" size={14} /> {hasil.ditambah} {jenis} masuk. {hasil.cadangan && <>Cadangan: {hasil.cadangan}</>}
          </p>
          {hasil.dilewati.length > 0 && <Dilewati d={hasil.dilewati} />}
          <p style={{ fontSize: 13, color: 'var(--ink2)', marginTop: 10 }}>Langkah berikutnya: nyalakan “Kunci Sheet dari edit manual” di atas.</p>
        </>
      )}
    </section>
  )
}

function Tabel({ data, target }: { data: { o: Record<string, unknown>; masalah: string[] }[]; target: Target[] }) {
  if (!target.length) return null
  return (
    <div style={{ overflowX: 'auto', marginTop: 12, border: '1px solid var(--line)', borderRadius: 10 }}>
      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: 'var(--card2)' }}>
            {target.map((t) => (
              <th key={t.f} style={{ textAlign: 'left', padding: '6px 8px', whiteSpace: 'nowrap', fontWeight: 600 }}>
                {t.label}
              </th>
            ))}
            <th style={{ textAlign: 'left', padding: '6px 8px' }}>Cek</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
              {target.map((t) => (
                <td key={t.f} style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>
                  {d.o[t.f] === undefined ? '' : t.f === 'pin' ? '••••' : String(d.o[t.f] === true ? 'YA' : d.o[t.f] === false ? 'TIDAK' : d.o[t.f])}
                </td>
              ))}
              <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', color: d.masalah.length ? 'var(--red)' : 'var(--green)' }}>
                {d.masalah.length ? d.masalah.join(', ') : 'OK'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Dilewati({ d }: { d: { kunci: string; alasan: string }[] }) {
  return (
    <details className="card" style={{ padding: 12, boxShadow: '0 0 0 1px var(--line)' }}>
      <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Lihat {d.length} yang dilewati</summary>
      <ul style={{ fontSize: 12, marginTop: 8, maxHeight: 200, overflow: 'auto' }}>
        {d.map((x, i) => (
          <li key={i} style={{ padding: '3px 0' }}>
            <b>{x.kunci}</b>: {x.alasan}
          </li>
        ))}
      </ul>
    </details>
  )
}

// ---------------------------------------------------------------------------
function PromptAi() {
  const salin = async () => {
    try {
      await navigator.clipboard.writeText(PROMPT_AI)
      toast('Prompt disalin. Tempel ke asisten AI, ganti [TEMPEL LINK] dengan link Sheet lamamu.')
    } catch {
      toast('Tidak bisa menyalin otomatis. Tekan lama teksnya lalu salin.')
    }
  }
  return (
    <section className="card" style={{ padding: 18 }}>
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h3 className="ttl" style={{ fontSize: 17 }}>4. Migrasi dengan bantuan AI</h3>
          <p style={{ color: 'var(--ink2)', fontSize: 13, margin: '4px 0 12px' }}>
            Untuk data lama yang masih berantakan di Google Sheet. AI hanya <b>membaca</b> Sheet lama, menunjukkan rencana, dan baru menulis ke spreadsheet <b>baru</b> setelah kamu balas “LANJUT”.
          </p>
        </div>
        <button className="btn brand" onClick={() => void salin()}>
          <Ikon n="file" size={15} /> Salin prompt
        </button>
      </div>
      <details>
        <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--brand)' }}>Lihat isi prompt</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11.5, background: 'var(--card2)', padding: 12, borderRadius: 10, marginTop: 8, maxHeight: 320, overflow: 'auto' }}>{PROMPT_AI}</pre>
      </details>
    </section>
  )
}
