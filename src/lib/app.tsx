import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from './api'
import { store } from './store'
import { fmtQty } from './util'
import { applyBrand } from './brand'
import type { Doc, MasterData, Session, SoEntry } from './types'

export type PrintTarget =
  | { kind: 'doc'; doc: Doc }
  | { kind: 'so'; tanggal: string; petugas: string; entries: SoEntry[] }

export interface Toast {
  id: number
  text: string
  tone: 'ok' | 'err' | 'info'
}

interface AppState {
  ready: boolean
  accessKey: string | null
  session: Session | null
  master: MasterData | null
  soQueue: SoEntry[]
  docQueue: Doc[]
  online: boolean
  syncing: boolean
  pendingCount: number
  toasts: Toast[]
  print: PrintTarget | null
  setPrint: (p: PrintTarget | null) => void
  toast: (text: string, tone?: Toast['tone']) => void
  refreshQueues: () => Promise<void>
  syncMaster: (key?: string) => Promise<boolean>
  syncAll: () => Promise<void>
  login: (nama: string, pin: string) => Promise<void>
  logout: () => Promise<void>
  setAccessKey: (k: string | null) => Promise<void>
}

const Ctx = createContext<AppState | null>(null)

export function useApp() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useApp di luar AppProvider')
  return c
}

const CHUNK = 400 // item per request (aman untuk batas waktu 10 detik)

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [accessKey, setKey] = useState<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [master, setMaster] = useState<MasterData | null>(null)
  const [soQueue, setSoQueue] = useState<SoEntry[]>([])
  const [docQueue, setDocQueue] = useState<Doc[]>([])
  const [online, setOnline] = useState(navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [print, setPrint] = useState<PrintTarget | null>(null)
  const toastId = useRef(0)
  const syncLock = useRef(false)

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = ++toastId.current
    setToasts((t) => [...t, { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'err' ? 6000 : 3000)
  }, [])

  const refreshQueues = useCallback(async () => {
    const [s, d] = await Promise.all([store.getSoQueue(), store.getDocQueue()])
    setSoQueue(s)
    setDocQueue(d)
  }, [])

  // Muat data dari IndexedDB saat aplikasi dibuka
  useEffect(() => {
    ;(async () => {
      const [k, s, m] = await Promise.all([store.getAccessKey(), store.getSession(), store.getMaster()])
      setKey(k ?? null)
      setSession(s ?? null)
      setMaster(m ?? null)
      if (m) applyBrand(m.pengaturan)
      await refreshQueues()
      setReady(true)
    })()
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [refreshQueues])

  const syncMaster = useCallback(
    async (key?: string) => {
      const k = key ?? accessKey
      if (!k) return false
      try {
        const m = await api.master(k)
        await store.setMaster(m)
        applyBrand(m.pengaturan)
        setMaster(m)
        return true
      } catch (e) {
        toast((e as Error).message, 'err')
        return false
      }
    },
    [accessKey, toast],
  )

  // Saat aplikasi dibuka & online: ambil Master_Barang terbaru sekali
  const autoSynced = useRef(false)
  useEffect(() => {
    if (ready && accessKey && navigator.onLine && !autoSynced.current) {
      autoSynced.current = true
      void syncMaster()
    }
  }, [ready, accessKey, syncMaster])

  const handleAuthError = useCallback(
    async (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        await store.clearSession()
        setSession(null)
        toast('Sesi login habis. Login ulang, lalu tekan Kirim lagi. Data tetap aman.', 'err')
        return true
      }
      return false
    },
    [toast],
  )

  const syncAll = useCallback(async () => {
    if (!session || syncLock.current) return
    syncLock.current = true
    setSyncing(true)
    let total = 0
    try {
      const so = await store.getSoQueue()
      for (let i = 0; i < so.length; i += CHUNK) {
        const part = so.slice(i, i + CHUNK)
        const r = await api.soBatch(
          session.token,
          part.map((e) => (e.rincian ? { ...e, catatan: [e.rincian, e.catatan].filter(Boolean).join('; ') } : e)),
        )
        await store.markSoSent(part)
        total += r.saved
      }
      const docs = await store.getDocQueue()
      // kirim per kelompok dokumen supaya baris per request tidak terlalu banyak
      let batch: Doc[] = []
      let rows = 0
      const flush = async () => {
        if (!batch.length) return
        const r = await api.transaksiBatch(
          session.token,
          batch.map((d) => ({
            ...d,
            items: d.items.map((x) =>
              x.unit ? { ...x, catatan: [`${fmtQty(x.unit.qty)} ${x.unit.satuan}`, x.catatan].filter(Boolean).join('; ') } : x,
            ),
          })),
        )
        await store.markDocsSent(batch)
        total += r.saved
        batch = []
        rows = 0
      }
      for (const d of docs) {
        if (rows + d.items.length > CHUNK) await flush()
        batch.push(d)
        rows += d.items.length
      }
      await flush()
      toast(total > 0 ? `Berhasil! ${total} baris tersimpan di Google Sheets.` : 'Semua data sudah terkirim.')
      void syncMaster() // stok sistem terbaru
    } catch (e) {
      if (!(await handleAuthError(e))) toast((e as Error).message, 'err')
    } finally {
      await refreshQueues()
      syncLock.current = false
      setSyncing(false)
    }
  }, [session, toast, refreshQueues, syncMaster, handleAuthError])

  const login = useCallback(
    async (nama: string, pin: string) => {
      if (!accessKey) throw new Error('Kode akses belum diisi')
      const s = await api.login(accessKey, nama, pin)
      const sess = { token: s.token, nama: s.nama }
      await store.setSession(sess)
      setSession(sess)
    },
    [accessKey],
  )

  const logout = useCallback(async () => {
    await store.clearSession()
    setSession(null)
  }, [])

  const setAccessKey = useCallback(async (k: string | null) => {
    if (k) await store.setAccessKey(k)
    else {
      await store.clearAccessKey()
      await store.clearSession()
      setSession(null)
    }
    setKey(k)
  }, [])

  const pendingCount = soQueue.length + docQueue.reduce((n, d) => n + d.items.length, 0)

  const value = useMemo<AppState>(
    () => ({
      ready,
      accessKey,
      session,
      master,
      soQueue,
      docQueue,
      online,
      syncing,
      pendingCount,
      toasts,
      print,
      setPrint,
      toast,
      refreshQueues,
      syncMaster,
      syncAll,
      login,
      logout,
      setAccessKey,
    }),
    [ready, accessKey, session, master, soQueue, docQueue, online, syncing, pendingCount, toasts, print, toast, refreshQueues, syncMaster, syncAll, login, logout, setAccessKey],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
