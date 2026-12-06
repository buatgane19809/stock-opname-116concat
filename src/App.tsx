import PenahanGalat from './shell/PenahanGalat'
import { useEffect } from 'react'
import { useApp } from './lib/app'
import { useRute, pergi } from './lib/rute'
import { Toasts } from './components/Toasts'
import Login from './pages/Login'
import PrintView from './pages/PrintView'
import PortalDepan from './shell/PortalDepan'
import Workspace from './shell/Workspace'
import { ambilModul, useDaftarModul } from './modul/registri'
import { setKirimPortal, setToastPortal } from './modul/konteks'
import { on } from './modul/peristiwa'
import { statusNotif } from './lib/notif'

export default function App() {
  const { ready, session, accessKey, print, toast, syncAll, syncMaster } = useApp()
  const rute = useRute()
  useDaftarModul() // render ulang saat modul baru terdaftar

  useEffect(() => {
    setToastPortal((p) => toast(p, 'info'))
    setKirimPortal(syncAll)
  }, [toast, syncAll])

  // Cek sekali saluran notifikasi (WA otomatis / Telegram) yang sudah diatur di Vercel.
  useEffect(() => {
    if (session) void statusNotif()
  }, [session])

  // Data Induk terkirim: perbarui daftar barang di HP, beri tahu kalau ada yang dilewati.
  useEffect(
    () =>
      on('induk:terkirim', (d) => {
        const lewat = (d as { dilewati?: string[] })?.dilewati ?? []
        if (lewat.length) toast(`Tidak tersimpan: ${lewat.slice(0, 3).join(', ')}${lewat.length > 3 ? ` +${lewat.length - 3} lagi` : ''}`, 'err')
        void syncMaster()
      }),
    [toast, syncMaster],
  )

  if (!ready) return <div className="min-h-dvh" style={{ background: 'var(--bg)' }} />
  if (print) return <PrintView target={print} />
  if (!accessKey || !session)
    return (
      <>
        <Login />
        <Toasts />
      </>
    )

  const m = rute.modul !== 'portal' ? ambilModul(rute.modul) : undefined
  return (
    <>
      <PenahanGalat nama="Tampilan utama" kunci={rute.modul + '/' + rute.halaman}>
        {m && !m.stub ? <Workspace m={m} halaman={rute.halaman} /> : <PortalDepan />}
      </PenahanGalat>
      {rute.modul !== 'portal' && !m && <Pindah />}
      <Toasts />
    </>
  )
}

/** Alamat modul tidak dikenal: kembali ke portal. */
function Pindah() {
  useEffect(() => pergi('portal'), [])
  return null
}
