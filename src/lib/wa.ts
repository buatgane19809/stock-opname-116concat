// Kirim dokumen lewat WhatsApp memakai link wa.me (tanpa API, gratis).
import { JENIS_INFO, type Doc } from './types'
import { fmtQty, qtyLabel, tanggalPanjang } from './util'

/** 0812-3456-789 / +62 812... -> 628123456789 */
export function normalizeWa(raw: string | undefined): string {
  let d = (raw ?? '').replace(/\D/g, '')
  if (d.startsWith('0')) d = '62' + d.slice(1)
  else if (d.startsWith('8')) d = '62' + d
  return d
}

export function docToWaText(doc: Doc, namaUsaha: string): string {
  const info = JENIS_INFO[doc.jenis]
  const lines = [
    `*${info.dok.toUpperCase()}*`,
    namaUsaha,
    `No: ${doc.noDok}`,
    `Tanggal: ${tanggalPanjang(doc.tanggal)}`,
  ]
  if (doc.pihak) lines.push(`${doc.jenis === 'ORDER' ? 'Kepada' : info.pihak}: ${doc.pihak}`)
  lines.push('')
  if (doc.jenis === 'ORDER') lines.push('Mohon dikirimkan barang berikut:')
  doc.items.forEach((x, i) => {
    lines.push(`${i + 1}. ${x.nama} — *${qtyLabel(x.qty, x.satuan, x.unit)}*${x.catatan ? ` (${x.catatan})` : ''}`)
  })
  if (doc.keterangan) lines.push('', `Keterangan: ${doc.keterangan}`)
  lines.push('', 'Terima kasih 🙏', `— ${doc.petugas}`)
  return lines.join('\n')
}

export function openWa(doc: Doc, namaUsaha: string) {
  const num = normalizeWa(doc.pihakWa)
  const text = encodeURIComponent(docToWaText(doc, namaUsaha))
  const url = num ? `https://wa.me/${num}?text=${text}` : `https://wa.me/?text=${text}`
  window.open(url, '_blank', 'noopener')
}

/** Barang yang jumlah datangnya tidak sama dengan pesanan. */
export function selisihPenerimaan(doc: Doc) {
  if (doc.jenis !== 'MASUK' || !doc.refNo) return []
  return doc.items
    .filter((x) => x.qtyPesan === undefined || x.qty !== x.qtyPesan)
    .map((x) => ({ ...x, beda: x.qty - (x.qtyPesan ?? 0) }))
}

export function laporanSelisihText(doc: Doc, namaUsaha: string): string {
  const rows = selisihPenerimaan(doc)
  const lines = [
    '*LAPORAN PENERIMAAN BARANG (TIDAK SESUAI)*',
    namaUsaha,
    `Ref. permintaan: ${doc.refNo}`,
    `Tanggal terima: ${tanggalPanjang(doc.tanggal)}`,
    '',
    'Barang yang tidak sesuai pesanan:',
  ]
  rows.forEach((x, i) => {
    const status =
      x.qtyPesan === undefined
        ? 'tidak ada di pesanan'
        : x.qty === 0
          ? 'TIDAK DATANG'
          : x.beda < 0
            ? `kurang ${fmtQty(-x.beda)}`
            : `lebih ${fmtQty(x.beda)}`
    lines.push(`${i + 1}. ${x.nama}: dipesan ${fmtQty(x.qtyPesan ?? 0)}, diterima ${fmtQty(x.qty)} ${x.satuan} → *${status}*`)
  })
  lines.push('', 'Mohon dicek dan dikonfirmasi. Terima kasih 🙏', `— ${doc.petugas}`)
  return lines.join('\n')
}

export function openWaSelisih(doc: Doc, namaUsaha: string) {
  const num = normalizeWa(doc.pihakWa)
  const text = encodeURIComponent(laporanSelisihText(doc, namaUsaha))
  window.open(num ? `https://wa.me/${num}?text=${text}` : `https://wa.me/?text=${text}`, '_blank', 'noopener')
}
