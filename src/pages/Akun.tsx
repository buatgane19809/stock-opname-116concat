import { useState } from 'react'
import { useApp } from '../lib/app'
import { brand } from '../lib/brand'
import { IconBrush, IconOut, IconSync } from '../components/Icons'

export default function Akun({ onKeluar, onPengaturan }: { onKeluar: () => void; onPengaturan: () => void }) {
  const { session, master, syncMaster, logout, setAccessKey, pendingCount, toast } = useApp()
  const [busy, setBusy] = useState(false)
  const syncedAt = master?.syncedAt ? new Date(master.syncedAt).toLocaleString('id-ID') : 'belum pernah'

  return (
    <div className="space-y-4">
      <section className="card">
        <p className="text-sm text-stone-500">Login sebagai</p>
        <p className="text-xl font-bold">{session?.nama}</p>
      </section>

      <button onClick={onKeluar} className="card w-full flex items-center gap-3 text-left active:bg-stone-50">
        <span className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 grid place-items-center">
          <IconOut />
        </span>
        <span className="flex-1">
          <span className="font-semibold block">Barang Keluar</span>
          <span className="text-sm text-stone-500">Kirim barang ke tempat lain + cetak Surat Jalan</span>
        </span>
        <span className="text-stone-300 text-2xl">›</span>
      </button>

      <button onClick={onPengaturan} className="card w-full flex items-center gap-3 text-left active:bg-stone-50">
        <span className="w-12 h-12 rounded-2xl bg-brand-soft text-brand grid place-items-center">
          <IconBrush />
        </span>
        <span className="flex-1">
          <span className="font-semibold block">Pengaturan</span>
          <span className="text-sm text-stone-500">Nama brand & outlet, warna, logo, kop surat</span>
        </span>
        <span className="text-stone-300 text-2xl">›</span>
      </button>

      <section className="card space-y-3">
        <h3 className="font-semibold">Data barang</h3>
        <p className="text-sm text-stone-500">
          {master?.items.length ?? 0} barang tersimpan di HP. Terakhir diperbarui: {syncedAt}.
        </p>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            if (await syncMaster()) toast('Data barang & stok sistem sudah terbaru.')
            setBusy(false)
          }}
          className="btn-primary w-full flex items-center justify-center gap-2"
        >
          <IconSync className={`w-5 h-5 ${busy ? 'animate-spin' : ''}`} /> Sync Master Data
        </button>
      </section>

      <section className="card space-y-3">
        <h3 className="font-semibold">Pasang di layar HP</h3>
        <p className="text-sm text-stone-500">
          Android (Chrome): ketuk menu ⋮ lalu <b>Tambahkan ke layar utama</b> / <b>Instal aplikasi</b>.<br />
          iPhone (Safari): ketuk tombol Bagikan lalu <b>Tambah ke Layar Utama</b>.
        </p>
      </section>

      <section className="card space-y-2">
        <button
          onClick={() => {
            if (pendingCount && !confirm(`Masih ada ${pendingCount} item belum terkirim. Data tetap tersimpan di HP. Tetap keluar?`)) return
            void logout()
          }}
          className="btn-ghost w-full"
        >
          Ganti petugas / Keluar
        </button>
        <button
          onClick={() => confirm('Hapus kode akses dari HP ini?') && setAccessKey(null)}
          className="w-full text-sm text-stone-400 py-2"
        >
          Ganti kode akses
        </button>
      </section>
      <p className="text-center text-xs text-stone-400">{brand.name} • v1.0</p>
    </div>
  )
}
