import { useEffect, useState } from 'react'
import { useApp, type PrintTarget } from '../lib/app'
import { brand } from '../lib/brand'
import { JENIS_INFO, TUJUAN_INFO, docTitle } from '../lib/types'
import { fmtQty, tanggalPanjang } from '../lib/util'
import { IconPrint, IconX } from '../components/Icons'

/** Tampilan cetak A4: Surat Jalan, Surat Permintaan Barang, Bukti Barang Masuk, Berita Acara SO.
 *  Tombol "Cetak / Simpan PDF" memakai fitur print browser (pilih "Simpan sebagai PDF"). */
export default function PrintView({ target }: { target: PrintTarget }) {
  const { setPrint, master } = useApp()
  const p = master?.pengaturan ?? {}
  const namaUsaha = p.Nama_Usaha || brand.name
  const kota = p.Kota || ''
  // Di layar HP, kertas A4 diperkecil supaya muat. Saat dicetak tetap ukuran asli.
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 16) / 794))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  let judul = ''
  let nomor = ''
  let tanggal = ''
  let meta: [string, string][] = []
  let ttd: string[] = []
  let ket = ''

  if (target.kind === 'doc') {
    const d = target.doc
    const info = JENIS_INFO[d.jenis]
    const tInfo = d.jenis === 'KELUAR' ? TUJUAN_INFO[d.tujuan ?? 'TRANSFER'] : null
    judul = docTitle(d).toUpperCase()
    nomor = d.noDok
    tanggal = d.tanggal
    meta = [
      ...(tInfo ? ([['Tujuan', tInfo.label]] as [string, string][]) : []),
      [tInfo?.pihak ?? info.pihak, d.pihak || '-'],
      ['Petugas', d.petugas],
    ]
    ket = d.keterangan
    if (d.refNo) meta.push(['Ref. permintaan', d.refNo])
    ttd = tInfo ? tInfo.ttd : d.jenis === 'ORDER' ? ['Pemohon', 'Disetujui', 'Gudang'] : ['Pengirim', 'Diterima oleh', 'Mengetahui']
  } else {
    judul = 'BERITA ACARA STOCK OPNAME'
    tanggal = target.tanggal
    nomor = `BA-SO-${target.tanggal.replaceAll('-', '')}`
    meta = [
      ['Petugas', target.petugas],
      ['Jumlah barang', String(target.entries.length)],
    ]
    ttd = ['Petugas Opname', 'Mengetahui']
  }

  return (
    <div className="min-h-dvh bg-stone-200 print:bg-white">
      <div className="print:hidden sticky top-0 z-10 bg-white shadow flex items-center gap-2 p-3">
        <button onClick={() => setPrint(null)} className="btn-ghost h-11 px-4 flex items-center gap-1">
          <IconX className="w-5 h-5" /> Tutup
        </button>
        <button onClick={() => window.print()} className="btn-primary h-11 px-4 flex-1 flex items-center justify-center gap-2">
          <IconPrint className="w-5 h-5" /> Cetak / Simpan PDF
        </button>
      </div>

      <div className="a4 mx-auto bg-white text-black shadow-lg print:shadow-none my-4 print:my-0" style={{ zoom }}>
        <header className="flex items-center gap-4 border-b-[3px] border-double border-black pb-3">
          <img src={brand.logo} alt="" className="w-16 h-16 object-contain" />
          <div className="flex-1">
            <h1 className="text-xl font-bold leading-tight">{namaUsaha}</h1>
            {p.Nama_Outlet && <p className="text-[13px] font-semibold">{p.Nama_Outlet}</p>}
            {p.Alamat && <p className="text-[12px]">{p.Alamat}</p>}
            {p.Telepon && <p className="text-[12px]">Telp/WA: {p.Telepon}</p>}
          </div>
        </header>

        <h2 className="text-center font-bold text-lg mt-5 tracking-wide underline underline-offset-4">{judul}</h2>
        <p className="text-center text-[12px] mb-4">No: {nomor}</p>

        <table className="text-[13px] mb-4">
          <tbody>
            <tr>
              <td className="pr-3 py-0.5">Tanggal</td>
              <td>: {tanggalPanjang(tanggal)}</td>
            </tr>
            {meta.map(([k, v]) => (
              <tr key={k}>
                <td className="pr-3 py-0.5">{k}</td>
                <td>: {v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {target.kind === 'doc' ? (
          <table className="w-full text-[13px] border-collapse doc-table">
            <thead>
              <tr>
                <th className="w-8">No</th>
                <th>Nama Barang</th>
                <th className="w-24">SKU</th>
                {target.doc.refNo && <th className="w-16">Dipesan</th>}
                <th className="w-16">{target.doc.refNo ? 'Diterima' : 'Jumlah'}</th>
                <th className="w-20">Satuan</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {target.doc.items.map((x, i) => (
                <tr key={i}>
                  <td className="text-center">{i + 1}</td>
                  <td>{x.nama}</td>
                  <td>{x.sku}</td>
                  {target.doc.refNo && <td className="text-center">{x.qtyPesan === undefined ? '-' : fmtQty(x.qtyPesan)}</td>}
                  <td className="text-center font-semibold">{x.unit ? fmtQty(x.unit.qty) : fmtQty(x.qty)}</td>
                  <td>{x.unit ? `${x.unit.satuan} (${fmtQty(x.qty)} ${x.satuan})` : x.satuan}</td>
                  <td>{x.catatan}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-[12px] border-collapse doc-table">
            <thead>
              <tr>
                <th className="w-8">No</th>
                <th>Nama Barang</th>
                <th className="w-20">Lokasi</th>
                <th className="w-16">Stok Sistem</th>
                <th className="w-16">Fisik</th>
                <th className="w-16">Selisih</th>
                <th className="w-16">Satuan</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {[...target.entries].sort((a, b) => a.timestamp.localeCompare(b.timestamp)).map((e, i) => {
                const s = e.stokSistem !== null ? e.qty - e.stokSistem : null
                return (
                  <tr key={e.id}>
                    <td className="text-center">{i + 1}</td>
                    <td>{e.nama}</td>
                    <td>{e.lokasi}</td>
                    <td className="text-center">{fmtQty(e.stokSistem)}</td>
                    <td className="text-center font-semibold">{fmtQty(e.qty)}</td>
                    <td className="text-center">{s === null ? '-' : (s > 0 ? '+' : '') + fmtQty(s)}</td>
                    <td>{e.satuan}</td>
                    <td>{[e.rincian, e.catatan].filter(Boolean).join('; ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}

        {ket && <p className="text-[13px] mt-3"><b>Keterangan:</b> {ket}</p>}

        <p className="text-[13px] mt-8 text-right">{kota ? `${kota}, ` : ''}{tanggalPanjang(tanggal)}</p>
        <div className="grid mt-2 text-center text-[13px]" style={{ gridTemplateColumns: `repeat(${ttd.length}, 1fr)` }}>
          {ttd.map((t) => (
            <div key={t}>
              <p>{t}</p>
              <div className="h-20" />
              <p className="whitespace-nowrap">( ............................ )</p>
            </div>
          ))}
        </div>
        {p.Catatan_Kaki && <p className="text-[11px] text-center mt-10 text-stone-600">{p.Catatan_Kaki}</p>}
      </div>
    </div>
  )
}
