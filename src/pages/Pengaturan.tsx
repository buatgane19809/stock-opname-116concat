import JudulHalaman from '../components/JudulHalaman'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { api } from '../lib/api'
import { PASANGAN_WARNA, WARNA_PILIHAN, applyBrand, brand, inisial, isColor, pratinjauWarna } from '../lib/brand'
import { gantiTema, gelapAktif } from '../lib/tema'
import { Ikon } from '../modul/ikon'
import { statusNotif, type StatusNotif } from '../lib/notif'

const MAX_LOGO = 45_000 // karakter (batas 1 sel Google Sheets 50.000)

/** Kecilkan gambar jadi kotak 512px, lalu ubah ke data URL yang muat di 1 sel Sheets. */
async function prosesLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, err) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => err(new Error('File bukan gambar.'))
      i.src = url
    })
    for (const size of [512, 384, 256, 192]) {
      const c = document.createElement('canvas')
      c.width = c.height = size
      const ctx = c.getContext('2d')!
      const pad = size * 0.06
      const s = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height)
      const w = img.width * s
      const h = img.height * s
      const draw = (bg: boolean) => {
        ctx.clearRect(0, 0, size, size)
        if (bg) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, size, size)
        }
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
      }
      draw(false)
      const png = c.toDataURL('image/png')
      if (png.length <= MAX_LOGO) return png
      draw(true)
      for (const q of [0.9, 0.8, 0.7, 0.6]) {
        const jpg = c.toDataURL('image/jpeg', q)
        if (jpg.length <= MAX_LOGO) return jpg
      }
    }
    throw new Error('Gambar terlalu rumit. Coba logo yang lebih sederhana.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

const FIELDS: { key: string; label: string; hint: string; type?: string }[] = [
  { key: 'Alamat', label: 'Alamat', hint: 'Jl. ... (untuk kop surat)' },
  { key: 'Telepon', label: 'Telepon / WA', hint: '08xxxxxxxxxx', type: 'tel' },
  { key: 'Kota', label: 'Kota', hint: 'Contoh: Sleman (untuk tanda tangan surat)' },
  { key: 'Catatan_Kaki', label: 'Catatan kaki surat', hint: 'Boleh kosong' },
]

export default function Pengaturan({ onBack }: { onBack: () => void }) {
  const { master, session, syncMaster, toast } = useApp()
  const awal = useMemo(() => master?.pengaturan ?? {}, [master])
  const [v, setV] = useState<Record<string, string>>(() => ({
    Nama_Usaha: awal.Nama_Usaha ?? '',
    Nama_Outlet: awal.Nama_Outlet ?? '',
    Warna_Tema: isColor(awal.Warna_Tema) ? awal.Warna_Tema : brand.color,
    Warna_Kedua: isColor(awal.Warna_Kedua) ? awal.Warna_Kedua : brand.color2,
    Logo: awal.Logo ?? '',
    Alamat: awal.Alamat ?? '',
    Telepon: awal.Telepon ?? '',
    Kota: awal.Kota ?? '',
    Catatan_Kaki: awal.Catatan_Kaki ?? '',
    Lead_Time_Hari: awal.Lead_Time_Hari ?? '2',
    Stok_Untuk_Hari: awal.Stok_Untuk_Hari ?? '7',
    WA_Ringkasan: awal.WA_Ringkasan ?? '',
  }))
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }))
  // Bandingkan dengan isi saat halaman dibuka (nilai bawaan yang belum pernah disimpan tidak dihitung "berubah").
  const [mula, setMula] = useState(v)
  const changed = Object.keys(v).filter((k) => mula[k] !== v[k])
  const logoSrc = v.Logo || ''
  const [gelap, setGelap] = useState(gelapAktif)

  // Pratinjau warna langsung di seluruh aplikasi; kembali ke warna tersimpan saat halaman ditutup.
  useEffect(() => {
    pratinjauWarna(v.Warna_Tema, v.Warna_Kedua)
  }, [v.Warna_Tema, v.Warna_Kedua])
  useEffect(() => () => applyBrand(), [])

  const simpan = async () => {
    if (!session) return
    if (!changed.length) return toast('Belum ada yang diubah.', 'info')
    setBusy(true)
    try {
      await api.savePengaturan(session.token, Object.fromEntries(changed.map((k) => [k, v[k]])))
      await syncMaster()
      setMula(v)
      toast('Pengaturan tersimpan. Semua HP ikut berubah saat dibuka lagi.')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <JudulHalaman judul="Pengaturan" lead="Nama usaha, warna, logo, dan kop surat dokumen." kanan={<button onClick={onBack} className="btn">Selesai</button>} />

      {/* Pratinjau */}
      <div className="mesh g-brand" style={{ padding: 18, minHeight: 130, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div className="flex items-center gap-3">
          {logoSrc ? (
            <img src={logoSrc} alt="" className="w-11 h-11 rounded-xl bg-white object-contain p-0.5" />
          ) : (
            <span className="w-11 h-11 rounded-xl bg-white grid place-items-center font-semibold" style={{ color: v.Warna_Tema }}>
              {inisial(v.Nama_Usaha || 'Portal')}
            </span>
          )}
          <div className="min-w-0">
            <p className="font-semibold leading-tight truncate">{v.Nama_Usaha || 'Nama usaha'}</p>
            <p className="text-xs truncate" style={{ opacity: 0.8 }}>{v.Nama_Outlet || 'Nama outlet'}</p>
          </div>
        </div>
        <p style={{ fontSize: 12, opacity: 0.85, marginTop: 14 }}>Pratinjau: begini warna kartu, tombol, dan ikon aplikasi.</p>
      </div>

      <section className="card space-y-4">
        <h3 className="font-semibold">Tampilan</h3>
        <div>
          <label className="lbl">Nama brand / usaha</label>
          <input value={v.Nama_Usaha} onChange={(e) => set('Nama_Usaha', e.target.value)} placeholder="Contoh: Kedai Senja" className="field" />
        </div>
        <div>
          <label className="lbl">Nama outlet</label>
          <input value={v.Nama_Outlet} onChange={(e) => set('Nama_Outlet', e.target.value)} placeholder="Contoh: Outlet Condongcatur" className="field" />
        </div>
        <div>
          <label className="lbl">Pasangan warna siap pakai</label>
          <div className="flex flex-wrap gap-2">
            {PASANGAN_WARNA.map(([nama, c1, c2]) => {
              const on = v.Warna_Tema.toLowerCase() === c1.toLowerCase() && v.Warna_Kedua.toLowerCase() === c2.toLowerCase()
              return (
                <button
                  key={nama}
                  type="button"
                  className={`fchip ${on ? 'on' : ''}`}
                  onClick={() => setV((x) => ({ ...x, Warna_Tema: c1, Warna_Kedua: c2 }))}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <span style={{ width: 14, height: 14, borderRadius: 99, background: `linear-gradient(135deg, ${c1} 50%, ${c2} 50%)` }} />
                  {nama}
                </button>
              )
            })}
          </div>
        </div>
        {(['Warna_Tema', 'Warna_Kedua'] as const).map((k) => (
          <div key={k}>
            <label className="lbl">{k === 'Warna_Tema' ? 'Warna utama (tombol & menu)' : 'Warna kedua (gradasi kartu)'}</label>
            <div className="flex flex-wrap gap-2 items-center">
              {WARNA_PILIHAN.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set(k, c)}
                  aria-label={c}
                  className="w-9 h-9 rounded-full"
                  style={{ background: c, boxShadow: v[k].toLowerCase() === c.toLowerCase() ? '0 0 0 2px var(--bg), 0 0 0 4px var(--ink)' : '0 0 0 1px var(--line)' }}
                />
              ))}
              <label className="w-9 h-9 rounded-full grid place-items-center text-lg leading-none relative" title="Warna lain" style={{ border: '2px dashed var(--line)', color: 'var(--ink3)' }}>
                +
                <input type="color" value={v[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} className="absolute inset-0 opacity-0" />
              </label>
            </div>
          </div>
        ))}
        <div className="list" style={{ boxShadow: '0 0 0 1px var(--line)' }}>
          <label className="li">
            <div className="ic" style={{ background: '#1c1c1e' }}>
              <Ikon n="moon" />
            </div>
            <div className="tx">
              <b>Mode gelap</b>
              <small>Hanya di HP ini, tidak mengubah HP lain</small>
            </div>
            <span className="sw">
              <input
                type="checkbox"
                checked={gelap}
                onChange={(e) => {
                  const r = (e.target as HTMLElement).getBoundingClientRect()
                  gantiTema(r.left + r.width / 2, r.top + r.height / 2)
                  setGelap(!gelap)
                }}
                aria-label="Mode gelap"
              />
              <span />
            </span>
          </label>
        </div>
        <div>
          <label className="lbl">Logo</label>
          <div className="flex items-center gap-3">
            {logoSrc ? (
              <img src={logoSrc} alt="" className="w-20 h-20 rounded-lg border border-stone-200 object-contain bg-card p-1" />
            ) : (
              <span className="w-20 h-20 rounded-lg grid place-items-center text-2xl font-semibold text-white" style={{ background: `linear-gradient(135deg, ${v.Warna_Tema}, ${v.Warna_Kedua})` }}>
                {inisial(v.Nama_Usaha || 'Portal')}
              </span>
            )}
            <div className="flex flex-col gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost h-10 px-4 text-sm">
                Pilih gambar
              </button>
              {v.Logo && (
                <button type="button" onClick={() => set('Logo', '')} className="text-xs text-rose-600">
                  Hapus logo (pakai inisial)
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  set('Logo', await prosesLogo(f))
                } catch (err) {
                  toast((err as Error).message, 'err')
                }
              }}
            />
          </div>
          <p className="text-xs text-stone-400 mt-2">Sebaiknya gambar kotak (persegi). Logo ini juga jadi ikon aplikasi di layar HP.</p>
        </div>
      </section>

      <section className="card space-y-4">
        <h3 className="font-semibold">Kop surat</h3>
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label className="lbl">{f.label}</label>
            <input value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} placeholder={f.hint} inputMode={f.type === 'tel' ? 'tel' : undefined} className="field" />
          </div>
        ))}
      </section>

      <section className="card space-y-4">
        <h3 className="font-semibold">Saran restock</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="lbl">Lama kiriman (hari)</label>
            <input inputMode="numeric" value={v.Lead_Time_Hari} onChange={(e) => set('Lead_Time_Hari', e.target.value.replace(/[^0-9]/g, ''))} className="field" />
          </div>
          <div>
            <label className="lbl">Stok cukup untuk (hari)</label>
            <input inputMode="numeric" value={v.Stok_Untuk_Hari} onChange={(e) => set('Stok_Untuk_Hari', e.target.value.replace(/[^0-9]/g, ''))} className="field" />
          </div>
        </div>
      </section>

      <Notifikasi wa={v.WA_Ringkasan} setWa={(x) => set('WA_Ringkasan', x)} tersimpan={mula.WA_Ringkasan === v.WA_Ringkasan && !!v.WA_Ringkasan} />

      <button onClick={simpan} disabled={busy || !changed.length} className="btn-primary w-full">
        {busy ? 'Menyimpan…' : changed.length ? `Simpan pengaturan (${changed.length})` : 'Tersimpan'}
      </button>
      <p className="text-xs text-stone-400 text-center px-4">
        Sudah terpasang di layar HP? Ikon & nama di layar utama baru berubah setelah aplikasi dihapus dari layar lalu dipasang lagi.
      </p>
    </div>
  )
}

/** Notifikasi gratis: status saluran (diatur di Vercel), nomor WA penerima ringkasan, tombol uji. */
function Notifikasi({ wa, setWa, tersimpan }: { wa: string; setWa: (x: string) => void; tersimpan: boolean }) {
  const { session, toast, online } = useApp()
  const [st, setSt] = useState<StatusNotif | null>(null)
  const [sibuk, setSibuk] = useState('')
  useEffect(() => {
    void statusNotif(true).then(setSt)
  }, [])
  const jalan = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    if (!session) return
    setSibuk(id)
    try {
      await fn()
      toast(ok)
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setSibuk('')
    }
  }
  const baris: [string, boolean | undefined, string][] = [
    ['Bot Telegram', st?.telegram, 'Gratis & resmi. Isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di Vercel.'],
    ['WA otomatis (OpenWA)', st?.wa, 'Opsional, butuh komputer yang menyala terus. Isi OPENWA_URL dan OPENWA_API_KEY di Vercel.'],
    ['Ringkasan tiap pagi 07.00', st?.pagi, 'Isi CRON_SECRET di Vercel (kata acak bebas).'],
  ]
  return (
    <section className="card space-y-4">
      <div>
        <h3 className="font-semibold">Notifikasi & WA otomatis</h3>
        <p className="text-sm" style={{ color: 'var(--ink2)' }}>
          Ringkasan stok (barang yang perlu dipesan, akurasi opname) dikirim ke Telegram dan/atau WhatsApp. Semuanya gratis.
        </p>
      </div>
      <div className="list" style={{ boxShadow: '0 0 0 1px var(--line)' }}>
        {baris.map(([judul, aktif, ket]) => (
          <div key={judul} className="li">
            <div className="tx">
              <b>{judul}</b>
              <small>{ket}</small>
            </div>
            <span className={`chip ${aktif ? 'ok' : ''}`}>{st === null ? '…' : aktif ? 'Aktif' : 'Belum diatur'}</span>
          </div>
        ))}
      </div>
      <div>
        <label className="lbl">Nomor WA penerima ringkasan (untuk WA otomatis)</label>
        <input value={wa} onChange={(e) => setWa(e.target.value)} inputMode="tel" placeholder="08xxxxxxxxxx (nomor pemilik)" className="field" />
        {!tersimpan && <p className="text-xs mt-1" style={{ color: 'var(--ink2)' }}>Tekan Simpan pengaturan di bawah dulu sebelum tes WA.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn" disabled={!online || !!sibuk || !st?.telegram} onClick={() => void jalan('tg', () => api.notifTes(session!.token, 'telegram'), 'Pesan tes terkirim ke Telegram.')}>
          {sibuk === 'tg' ? 'Mengirim…' : 'Tes Telegram'}
        </button>
        <button className="btn" disabled={!online || !!sibuk || !st?.wa || !tersimpan} onClick={() => void jalan('wa', () => api.notifTes(session!.token, 'wa'), 'Pesan tes terkirim ke WhatsApp.')}>
          {sibuk === 'wa' ? 'Mengirim…' : 'Tes WA'}
        </button>
        <button
          className="btn brand"
          disabled={!online || !!sibuk || !(st?.telegram || st?.wa)}
          onClick={() => void jalan('rk', () => api.kirimRingkasan(session!.token), 'Ringkasan stok terkirim.')}
        >
          {sibuk === 'rk' ? 'Mengirim…' : 'Kirim ringkasan sekarang'}
        </button>
      </div>
    </section>
  )
}
