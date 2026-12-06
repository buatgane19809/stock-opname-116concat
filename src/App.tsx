import { useState } from 'react'
import { useApp } from './lib/app'
import { BottomNav, Header, SyncBar, Toasts, type Tab } from './components/Chrome'
import Login from './pages/Login'
import Opname from './pages/Opname'
import Transaksi from './pages/Transaksi'
import Dokumen from './pages/Dokumen'
import Akun from './pages/Akun'
import PrintView from './pages/PrintView'
import Pengaturan from './pages/Pengaturan'

export default function App() {
  const { ready, session, accessKey, print } = useApp()
  const [tab, setTab] = useState<Tab>('MASUK')

  if (!ready) return <div className="min-h-dvh bg-brand" />
  if (print) return <PrintView target={print} />
  if (!accessKey || !session)
    return (
      <>
        <Login />
        <Toasts />
      </>
    )

  return (
    <div className="min-h-dvh bg-stone-100">
      <Header onAccount={() => setTab('AKUN')} />
      <main className="max-w-xl mx-auto p-4 pb-44">
        {tab === 'SO' && <Opname />}
        {(tab === 'MASUK' || tab === 'KELUAR' || tab === 'ORDER') && <Transaksi jenis={tab} />}
        {tab === 'DOK' && <Dokumen />}
        {tab === 'AKUN' && <Akun onKeluar={() => setTab('KELUAR')} onPengaturan={() => setTab('SET')} />}
        {tab === 'SET' && <Pengaturan onBack={() => setTab('AKUN')} />}
      </main>
      <SyncBar />
      <BottomNav tab={tab} setTab={setTab} />
      <Toasts />
    </div>
  )
}
