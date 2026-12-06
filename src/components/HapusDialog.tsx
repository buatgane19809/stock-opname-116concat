import { useState } from 'react'
import { IconTrash } from './Icons'

const ALASAN = ['Salah input jumlah', 'Salah pilih barang', 'Dobel / terkirim 2x', 'Transaksi batal']

/** Konfirmasi hapus data yang sudah masuk Google Sheet. Wajib isi alasan (dicatat di tab Log_Hapus). */
export default function HapusDialog({
  judul,
  rincian,
  onBatal,
  onHapus,
}: {
  judul: string
  rincian: string
  onBatal: () => void
  onHapus: (alasan: string) => Promise<void>
}) {
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => !busy && onBatal()}>
      <div className="bg-card rounded-xl w-full max-w-md p-5 space-y-4 animate-[pop_.15s_ease-out]" onClick={(e) => e.stopPropagation()}>
        <div className="flex gap-3">
          <span className="w-11 h-11 shrink-0 rounded-lg bg-rose-100 text-rose-600 grid place-items-center">
            <IconTrash className="w-6 h-6" />
          </span>
          <div className="min-w-0">
            <h3 className="font-bold leading-tight">{judul}</h3>
            <p className="text-sm text-stone-500">{rincian}</p>
          </div>
        </div>
        <div>
          <label className="lbl">Alasan dihapus</label>
          <div className="flex flex-wrap gap-2 mb-2">
            {ALASAN.map((a) => (
              <button key={a} onClick={() => setAlasan(a)} className={`px-3 h-9 rounded-full text-sm border ${alasan === a ? 'bg-rose-600 text-white border-rose-600' : 'border-stone-200'}`}>
                {a}
              </button>
            ))}
          </div>
          <input value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Atau tulis alasan lain" className="field" />
        </div>
        <p className="text-xs text-stone-500">
          Data dihapus dari Google Sheet, stok ikut terkoreksi. Salinannya tetap tersimpan di tab <b>Log_Hapus</b> (siapa, kapan, alasan), jadi masih bisa dilacak.
        </p>
        <div className="flex gap-2">
          <button disabled={busy} onClick={onBatal} className="btn-ghost flex-1">
            Batal
          </button>
          <button
            disabled={busy || alasan.trim().length < 3}
            onClick={async () => {
              setBusy(true)
              try {
                await onHapus(alasan.trim())
              } finally {
                setBusy(false)
              }
            }}
            className="flex-[2] h-14 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-50"
          >
            {busy ? 'Menghapus…' : 'Hapus permanen'}
          </button>
        </div>
      </div>
    </div>
  )
}
