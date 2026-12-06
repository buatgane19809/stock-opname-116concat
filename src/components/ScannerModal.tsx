import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { IconX } from './Icons'
import { beep, vibrate } from '../lib/util'

const FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
]

export default function ScannerModal({ onResult, onClose }: { onResult: (code: string) => void; onClose: () => void }) {
  const [error, setError] = useState('')
  const done = useRef(false)

  useEffect(() => {
    const el = 'scanner-region'
    const scanner = new Html5Qrcode(el, { formatsToSupport: FORMATS, verbose: false })
    let started = false
    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: (w, h) => ({ width: Math.min(w * 0.85, 340), height: Math.min(h * 0.5, 200) }) },
        (text) => {
          if (done.current) return
          done.current = true
          beep()
          vibrate(60)
          onResult(text.trim())
        },
        () => {},
      )
      .then(() => {
        started = true
      })
      .catch((e: unknown) => {
        setError(
          String(e).includes('Permission')
            ? 'Izin kamera ditolak. Buka pengaturan browser dan izinkan kamera untuk situs ini.'
            : 'Kamera tidak bisa dibuka. Pastikan situs dibuka lewat https dan kamera tidak dipakai aplikasi lain.',
        )
      })
    return () => {
      if (started) scanner.stop().then(() => scanner.clear()).catch(() => {})
    }
  }, [onResult])

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col">
      <div className="flex items-center justify-between p-4 text-white">
        <span className="font-semibold">Arahkan kamera ke barcode</span>
        <button onClick={onClose} className="p-2 rounded-full bg-white/10 active:bg-white/20" aria-label="Tutup">
          <IconX />
        </button>
      </div>
      <div className="flex-1 flex items-center justify-center px-3">
        <div id="scanner-region" className="w-full max-w-md overflow-hidden rounded-2xl" />
      </div>
      {error && <p className="m-4 p-3 rounded-xl bg-rose-600 text-white text-sm">{error}</p>}
      <p className="text-center text-white/60 text-sm pb-8 px-6">
        Barcode tidak terbaca? Tutup, lalu ketik SKU atau nama barang secara manual.
      </p>
    </div>
  )
}
