import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { store } from './store'
import { useApp } from './app'
import type { Dashboard } from './types'
import { emit } from '../modul/peristiwa'

/** Data dashboard: tampilkan salinan terakhir di HP dulu (bisa offline), lalu ambil yang terbaru dari Sheet. */
export function useDashboard(hari: number) {
  const { accessKey, toast } = useApp()
  const [data, setData] = useState<Dashboard | null>(null)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!accessKey) return
    setLoading(true)
    try {
      const d = { ...(await api.dashboard(accessKey, hari)), fetchedAt: new Date().toISOString() }
      await store.setDashboard(hari, d)
      emit('dashboard:baru', { hari })
      setData(d)
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setLoading(false)
    }
  }, [accessKey, hari, toast])

  useEffect(() => {
    let alive = true
    store.getDashboard(hari).then((c) => {
      if (alive) setData(c ?? null)
    })
    if (navigator.onLine) void refresh()
    return () => {
      alive = false
    }
  }, [hari, refresh])

  return { data, loading, refresh }
}
