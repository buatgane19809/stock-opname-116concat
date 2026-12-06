import type { Doc, Item, MasterData, Restock, Session, SoEntry, Supplier } from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function call<T>(path: string, init: RequestInit & { key?: string; token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (init.key) headers['x-app-key'] = init.key
  if (init.token) headers['authorization'] = `Bearer ${init.token}`
  let res: Response
  try {
    res = await fetch(path, { ...init, headers })
  } catch {
    throw new ApiError(0, 'Tidak ada koneksi internet. Data tetap aman di HP, kirim lagi nanti.')
  }
  let body: { ok?: boolean; error?: string } & Record<string, unknown> = {}
  try {
    body = await res.json()
  } catch {
    /* respons bukan JSON */
  }
  if (!res.ok || body.ok === false) {
    throw new ApiError(res.status, body.error || `Server error (${res.status})`)
  }
  return body as T
}

export const api = {
  master: async (key: string): Promise<MasterData> => {
    const r = await call<{ items: Item[]; petugas: string[]; supplier?: Supplier[]; pengaturan: Record<string, string> }>('/api/master', {
      method: 'GET',
      key,
    })
    return { items: r.items, petugas: r.petugas, supplier: r.supplier ?? [], pengaturan: r.pengaturan, syncedAt: new Date().toISOString() }
  },
  restock: (key: string) => call<{ items: Restock[]; leadTime: number; hariStok: number }>('/api/restock', { method: 'GET', key }),
  savePengaturan: (token: string, values: Record<string, string>) =>
    call<{ saved: number }>('/api/pengaturan', { method: 'POST', token, body: JSON.stringify({ values }) }),
  login: (key: string, nama: string, pin: string) =>
    call<Session>('/api/login', { method: 'POST', key, body: JSON.stringify({ nama, pin }) }),
  soBatch: (token: string, entries: SoEntry[]) =>
    call<{ saved: number; skipped: number }>('/api/so/batch', {
      method: 'POST',
      token,
      body: JSON.stringify({ entries }),
    }),
  transaksiBatch: (token: string, docs: Doc[]) =>
    call<{ saved: number; skipped: number }>('/api/transaksi/batch', {
      method: 'POST',
      token,
      body: JSON.stringify({ docs }),
    }),
}
