import { useState } from 'react'
import { useApp } from '../lib/app'
import { brand } from '../lib/brand'

export default function Login() {
  const { accessKey, setAccessKey, syncMaster, master, login, toast } = useApp()
  const [key, setKey] = useState('')
  const [nama, setNama] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)

  const submitKey = async () => {
    if (!key.trim()) return
    setBusy(true)
    const ok = await syncMaster(key.trim())
    if (ok) await setAccessKey(key.trim())
    setBusy(false)
  }

  const submitLogin = async () => {
    if (!nama || pin.length < 4) return
    setBusy(true)
    try {
      await login(nama, pin)
      toast(`Selamat bekerja, ${nama}!`)
    } catch (e) {
      toast((e as Error).message, 'err')
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  const pad = (d: string) => {
    if (d === 'del') setPin((p) => p.slice(0, -1))
    else if (pin.length < 8) setPin((p) => p + d)
  }

  return (
    <div className="min-h-dvh relative overflow-hidden flex flex-col items-center px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-8" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <img src={brand.logo} alt="" className="relative w-20 h-20 rounded-xl bg-card p-1.5 object-contain" style={{ boxShadow: 'var(--shadow)' }} />
      <h1 className="h1 relative mt-4 text-center">{brand.name}</h1>
      <p className="relative text-sm text-center" style={{ color: 'var(--ink2)' }}>{brand.tagline}</p>

      <div className="relative mt-8 w-full max-w-sm card glass p-5">
        {!accessKey ? (
          <>
            <h2 className="font-semibold text-lg">Kode akses</h2>
            <p className="text-sm text-stone-500 mb-4">Minta kode akses ke admin. Cukup diisi sekali di HP ini.</p>
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitKey()}
              type="password"
              autoComplete="off"
              placeholder="Ketik kode akses"
              className="w-full h-14 px-4 rounded-lg border-2 border-stone-200 focus:border-brand outline-none text-lg"
            />
            <button onClick={submitKey} disabled={busy || !key.trim()} className="mt-4 w-full h-14 rounded-lg bg-brand text-white font-semibold disabled:opacity-50">
              {busy ? 'Memeriksa…' : 'Lanjut'}
            </button>
          </>
        ) : !nama ? (
          <>
            <h2 className="font-semibold text-lg">Siapa yang bertugas?</h2>
            <p className="text-sm text-stone-500 mb-4">Pilih nama kamu.</p>
            <div className="grid grid-cols-2 gap-2 max-h-[45vh] overflow-y-auto">
              {(master?.petugas ?? []).map((p) => (
                <button key={p} onClick={() => setNama(p)} className="h-14 rounded-lg bg-stone-100 active:bg-brand-soft font-semibold truncate px-2">
                  {p}
                </button>
              ))}
            </div>
            {!master?.petugas?.length && (
              <p className="text-sm text-amber-700">Belum ada petugas. Isi tab “Petugas” di Google Sheet, lalu buka ulang aplikasi.</p>
            )}
            <button onClick={() => setAccessKey(null)} className="mt-4 text-xs text-stone-400 underline w-full">
              Ganti kode akses
            </button>
          </>
        ) : (
          <>
            <button onClick={() => { setNama(''); setPin('') }} className="text-sm text-brand mb-2">
              ‹ Bukan {nama}?
            </button>
            <h2 className="font-semibold text-lg">Halo {nama}, masukkan PIN</h2>
            <div className="flex justify-center gap-3 my-5">
              {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                <span key={i} className={`w-4 h-4 rounded-full ${i < pin.length ? 'bg-brand' : 'bg-stone-200'}`} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((d) => (
                <button
                  key={d}
                  disabled={busy}
                  onClick={() => (d === 'ok' ? submitLogin() : pad(d))}
                  className={`h-16 rounded-lg text-2xl font-semibold active:scale-95 transition ${
                    d === 'ok' ? 'bg-brand text-white text-base' : d === 'del' ? 'bg-stone-100 text-base' : 'bg-stone-100'
                  }`}
                >
                  {d === 'del' ? 'Hapus' : d === 'ok' ? (busy ? '…' : 'Masuk') : d}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
