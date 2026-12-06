import { useApp } from '../lib/app'
import { brand } from '../lib/brand'
import { IconClipboard, IconCloudOff, IconDoc, IconIn, IconCart, IconMenu, IconSync, IconUser } from './Icons'

export type Tab = 'SO' | 'MASUK' | 'KELUAR' | 'ORDER' | 'DOK' | 'AKUN' | 'SET'

export function Header({ onAccount }: { onAccount: () => void }) {
  const { session, online } = useApp()
  return (
    <header className="sticky top-0 z-30 bg-brand text-white shadow-md pt-[env(safe-area-inset-top)]">
      <div className="max-w-xl mx-auto flex items-center gap-3 px-4 h-16">
        <img src={brand.logo} alt="" className="w-10 h-10 rounded-xl bg-white object-contain p-0.5" />
        <div className="flex-1 min-w-0">
          <h1 className="font-bold leading-tight truncate">{brand.name}</h1>
          <p className="text-xs text-white/75 truncate">{brand.tagline}</p>
        </div>
        {!online && (
          <span className="flex items-center gap-1 text-xs bg-white/15 rounded-full px-2 py-1">
            <IconCloudOff className="w-4 h-4" /> Offline
          </span>
        )}
        <button onClick={onAccount} className="flex items-center gap-1.5 bg-white/15 active:bg-white/25 rounded-full pl-2 pr-3 py-1.5 text-sm max-w-[40%]">
          <IconUser className="w-4 h-4 shrink-0" />
          <span className="truncate">{session?.nama}</span>
        </button>
      </div>
    </header>
  )
}

const TABS: { id: Tab; label: string; Icon: typeof IconIn }[] = [
  { id: 'MASUK', label: 'Terima', Icon: IconIn },
  { id: 'SO', label: 'Opname', Icon: IconClipboard },
  { id: 'ORDER', label: 'Minta', Icon: IconCart },
  { id: 'DOK', label: 'Dokumen', Icon: IconDoc },
  { id: 'AKUN', label: 'Menu', Icon: IconMenu },
]

export function BottomNav({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { docQueue } = useApp()
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-xl mx-auto grid grid-cols-5">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id || (id === 'AKUN' && (tab === 'KELUAR' || tab === 'SET'))
          return (
            <button key={id} onClick={() => setTab(id)} className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs ${active ? 'text-brand font-semibold' : 'text-stone-500'}`}>
              {active && <span className="absolute top-0 h-1 w-10 rounded-b-full bg-brand" />}
              <Icon className="w-6 h-6" />
              {label}
              {id === 'DOK' && docQueue.length > 0 && (
                <span className="absolute top-1.5 right-[22%] min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] grid place-items-center">{docQueue.length}</span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function SyncBar() {
  const { pendingCount, syncing, syncAll, online } = useApp()
  if (!pendingCount) return null
  return (
    <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 px-4 pb-2 pointer-events-none">
      <button
        onClick={syncAll}
        disabled={syncing}
        className="pointer-events-auto max-w-xl mx-auto w-full h-14 rounded-2xl bg-stone-900 text-white font-semibold shadow-xl flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-70"
      >
        <IconSync className={`w-5 h-5 ${syncing ? 'animate-spin' : ''}`} />
        {syncing ? 'Mengirim…' : `Kirim / Sync Hasil (${pendingCount} item)`}
        {!online && !syncing && <span className="text-xs font-normal text-white/60">• offline</span>}
      </button>
    </div>
  )
}

export function Toasts() {
  const { toasts } = useApp()
  return (
    <div className="fixed top-[calc(4.5rem+env(safe-area-inset-top))] inset-x-0 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none">
      {toasts.slice(-1).map((t) => (
        <div
          key={t.id}
          className={`max-w-md w-full rounded-2xl px-4 py-3 text-sm font-medium shadow-lg animate-[pop_.2s_ease-out] ${
            t.tone === 'ok' ? 'bg-emerald-600 text-white' : t.tone === 'err' ? 'bg-rose-600 text-white' : 'bg-stone-800 text-white'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  )
}
