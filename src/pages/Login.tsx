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
    <div className="min-h-dvh bg-gradient-to-b from-brand to-brand-dark flex flex-col items-center px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-8 text-white">
      <img src={brand.logo} alt="" className="w-24 h-24 rounded-3xl bg-white p-1.5 object-contain shadow-xl" />
      <h1 className="mt-4 text-2xl font-bold text-center">{brand.name}</h1>
      <p className="text-white/70 text-sm text-center">{brand.tagline}</p>

      <div className="mt-8 w-full max-w-sm bg-white text-stone-800 rounded-3xl p-5 shadow-2xl">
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
              className="w-full h-14 px-4 rounded-2xl border-2 border-stone-200 focus:border-brand outline-none text-lg"
            />
            <button onClick={submitKey} disabled={busy || !key.trim()} className="mt-4 w-full h-14 rounded-2xl bg-brand text-white font-semibold disabled:opacity-50">
              {busy ? 'Memeriksa…' : 'Lanjut'}
            </button>
          </>
        ) : !nama ? (
          <>
            <h2 className="font-semibold text-lg">Siapa yang bertugas?</h2>
            <p className="text-sm text-stone-500 mb-4">Pilih nama kamu.</p>
            <div className="grid grid-cols-2 gap-2 max-h-[45vh] overflow-y-auto">
              {(master?.petugas ?? []).map((p) => (
                <button key={p} onClick={() => setNama(p)} className="h-14 rounded-2xl bg-stone-100 active:bg-brand-soft font-semibold truncate px-2">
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
                  className={`h-16 rounded-2xl text-2xl font-semibold active:scale-95 transition ${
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
