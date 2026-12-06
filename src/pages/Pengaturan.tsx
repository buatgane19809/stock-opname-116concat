import { useMemo, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { api } from '../lib/api'
import { WARNA_PILIHAN, brand, isColor } from '../lib/brand'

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
    Logo: awal.Logo ?? '',
    Alamat: awal.Alamat ?? '',
    Telepon: awal.Telepon ?? '',
    Kota: awal.Kota ?? '',
    Catatan_Kaki: awal.Catatan_Kaki ?? '',
    Lead_Time_Hari: awal.Lead_Time_Hari ?? '2',
    Stok_Untuk_Hari: awal.Stok_Untuk_Hari ?? '7',
  }))
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }))
  const changed = Object.keys(v).filter((k) => (awal[k] ?? '') !== v[k])
  const logoSrc = v.Logo || '/logo.png'

  const simpan = async () => {
    if (!session) return
    if (!changed.length) return toast('Belum ada yang diubah.', 'info')
    setBusy(true)
    try {
      await api.savePengaturan(session.token, Object.fromEntries(changed.map((k) => [k, v[k]])))
      await syncMaster()
      toast('Pengaturan tersimpan. Semua HP ikut berubah saat dibuka lagi.')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-brand font-medium">‹ Kembali ke Menu</button>

      {/* Pratinjau */}
      <div className="rounded-3xl overflow-hidden shadow-sm">
        <div className="flex items-center gap-3 px-4 h-16 text-white" style={{ background: v.Warna_Tema }}>
          <img src={logoSrc} alt="" className="w-10 h-10 rounded-xl bg-white object-contain p-0.5" />
          <div className="min-w-0">
            <p className="font-bold leading-tight truncate">{v.Nama_Usaha || 'Nama usaha'}</p>
            <p className="text-xs text-white/75 truncate">{v.Nama_Outlet || 'Nama outlet'}</p>
          </div>
        </div>
        <div className="bg-white px-4 py-2 text-xs text-stone-500">Pratinjau tampilan aplikasi</div>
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
          <label className="lbl">Warna</label>
          <div className="flex flex-wrap gap-2 items-center">
            {WARNA_PILIHAN.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set('Warna_Tema', c)}
                aria-label={c}
                className={`w-9 h-9 rounded-full border-2 ${v.Warna_Tema.toLowerCase() === c.toLowerCase() ? 'border-stone-900 scale-110' : 'border-white shadow'}`}
                style={{ background: c }}
              />
            ))}
            <label className="w-9 h-9 rounded-full border-2 border-dashed border-stone-300 grid place-items-center text-stone-400 text-lg relative overflow-hidden" title="Warna lain">
              +
              <input type="color" value={v.Warna_Tema} onChange={(e) => set('Warna_Tema', e.target.value.toUpperCase())} className="absolute inset-0 opacity-0" />
            </label>
          </div>
        </div>
        <div>
          <label className="lbl">Logo</label>
          <div className="flex items-center gap-3">
            <img src={logoSrc} alt="" className="w-20 h-20 rounded-2xl border border-stone-200 object-contain bg-white p-1" />
            <div className="flex flex-col gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost h-10 px-4 text-sm">
                Pilih gambar
              </button>
              {v.Logo && (
                <button type="button" onClick={() => set('Logo', '')} className="text-xs text-rose-600">
                  Pakai logo bawaan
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

      <button onClick={simpan} disabled={busy || !changed.length} className="btn-primary w-full">
        {busy ? 'Menyimpan…' : changed.length ? `Simpan pengaturan (${changed.length})` : 'Tersimpan'}
      </button>
      <p className="text-xs text-stone-400 text-center px-4">
        Sudah terpasang di layar HP? Ikon & nama di layar utama baru berubah setelah aplikasi dihapus dari layar lalu dipasang lagi.
      </p>
    </div>
  )
}
