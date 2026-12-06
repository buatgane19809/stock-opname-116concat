// Penyimpanan lokal di HP (IndexedDB) memakai idb-keyval.
import { get, set, del, update } from 'idb-keyval'
import type { Dashboard, Doc, Draft, Jenis, MasterData, RestockData, Session, SoEntry } from './types'

const K = {
  accessKey: 'accessKey',
  session: 'session',
  master: 'master',
  soQueue: 'queue_so',
  docQueue: 'queue_docs',
  soHistory: 'history_so',
  docHistory: 'history_docs',
  lokasi: 'lastLokasi',
  draft: (j: Jenis) => `draft_${j}`,
  autoCam: 'autoCamera',
  restock: 'restock',
  dash: (h: number) => `dashboard_${h}`,
}

const MAX_SO_HISTORY = 3000
const MAX_DOC_HISTORY = 300

export const store = {
  getAccessKey: () => get<string>(K.accessKey),
  setAccessKey: (v: string) => set(K.accessKey, v),
  clearAccessKey: () => del(K.accessKey),
  getSession: () => get<Session>(K.session),
  setSession: (s: Session) => set(K.session, s),
  clearSession: () => del(K.session),

  getMaster: () => get<MasterData>(K.master),
  setMaster: (m: MasterData) => set(K.master, m),

  getRestock: () => get<RestockData>(K.restock),
  setRestock: (r: RestockData) => set(K.restock, r),

  getDashboard: (h: number) => get<Dashboard>(K.dash(h)),
  setDashboard: (h: number, d: Dashboard) => set(K.dash(h), d),

  /** Setelah data dihapus dari Sheet: buang juga dari riwayat di HP. */
  forgetDocs: (ids: string[]) => update<Doc[]>(K.docHistory, (h) => (h ?? []).filter((x) => !ids.includes(x.id))),
  forgetSo: (ids: string[]) => update<SoEntry[]>(K.soHistory, (h) => (h ?? []).filter((x) => !ids.includes(x.id))),

  getLokasi: async () => (await get<string>(K.lokasi)) ?? '',
  setLokasi: (v: string) => set(K.lokasi, v),
  getAutoCam: async () => (await get<boolean>(K.autoCam)) ?? false,
  setAutoCam: (v: boolean) => set(K.autoCam, v),

  // ---- Antrean Stock Opname ----
  getSoQueue: async () => (await get<SoEntry[]>(K.soQueue)) ?? [],
  addSo: (e: SoEntry) => update<SoEntry[]>(K.soQueue, (q) => [...(q ?? []), e]),
  removeSo: (id: string) => update<SoEntry[]>(K.soQueue, (q) => (q ?? []).filter((x) => x.id !== id)),
  updateSo: (e: SoEntry) => update<SoEntry[]>(K.soQueue, (q) => (q ?? []).map((x) => (x.id === e.id ? e : x))),
  /** Setelah sukses kirim: hapus dari antrean, pindahkan ke riwayat (untuk Berita Acara). */
  markSoSent: async (sent: SoEntry[]) => {
    const ids = new Set(sent.map((s) => s.id))
    await update<SoEntry[]>(K.soQueue, (q) => (q ?? []).filter((x) => !ids.has(x.id)))
    await update<SoEntry[]>(K.soHistory, (h) =>
      [...sent.map((s) => ({ ...s, terkirim: true })), ...(h ?? [])].slice(0, MAX_SO_HISTORY),
    )
  },
  getSoHistory: async () => (await get<SoEntry[]>(K.soHistory)) ?? [],

  // ---- Antrean dokumen (Masuk / Keluar / Order) ----
  getDocQueue: async () => (await get<Doc[]>(K.docQueue)) ?? [],
  addDoc: (d: Doc) => update<Doc[]>(K.docQueue, (q) => [...(q ?? []), d]),
  removeDoc: (id: string) => update<Doc[]>(K.docQueue, (q) => (q ?? []).filter((x) => x.id !== id)),
  markDocsSent: async (sent: Doc[]) => {
    const ids = new Set(sent.map((s) => s.id))
    await update<Doc[]>(K.docQueue, (q) => (q ?? []).filter((x) => !ids.has(x.id)))
    await update<Doc[]>(K.docHistory, (h) =>
      [...sent.map((s) => ({ ...s, terkirim: true })), ...(h ?? [])].slice(0, MAX_DOC_HISTORY),
    )
  },
  getDocHistory: async () => (await get<Doc[]>(K.docHistory)) ?? [],

  // ---- Draft keranjang per jenis (supaya tidak hilang kalau aplikasi tertutup) ----
  getDraft: (j: Jenis) => get<Draft>(K.draft(j)),
  setDraft: (j: Jenis, d: Draft) => set(K.draft(j), d),
  clearDraft: (j: Jenis) => del(K.draft(j)),
}
