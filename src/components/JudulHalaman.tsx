import type { ReactNode } from 'react'

/** Judul halaman gaya portal: judul besar + kalimat penjelas, tombol opsional di kanan. */
export default function JudulHalaman({ judul, lead, kanan }: { judul: string; lead?: ReactNode; kanan?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 flex-wrap">
      <div className="flex-1 min-w-[200px]">
        <h1 className="h1">{judul}</h1>
        {lead && <p className="lead" style={{ marginBottom: 4 }}>{lead}</p>}
      </div>
      {kanan && <div className="flex items-center gap-2 flex-wrap">{kanan}</div>}
    </div>
  )
}
