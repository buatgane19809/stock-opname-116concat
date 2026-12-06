// Tombol kanan atas: mode gelap, notifikasi (panel), profil (panel).
import { useState } from 'react'
import { useApp } from '../lib/app'
import { pergi } from '../lib/rute'
import { gantiTema, gelapAktif } from '../lib/tema'
import { Ikon } from '../modul/ikon'
import { useNotifikasi } from './notifikasi'
import { Panel, TombolTema } from './umum'

const inisialNama = (n?: string) =>
  (n ?? '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

export default function KananAtas({ notif = true }: { notif?: boolean }) {
  const [buka, setBuka] = useState<'' | 'notif' | 'profil'>('')
  return (
    <>
      <TombolTema />
      {notif && <TombolNotif buka={buka === 'notif'} setBuka={(b) => setBuka(b ? 'notif' : '')} />}
      <TombolProfil buka={buka === 'profil'} setBuka={(b) => setBuka(b ? 'profil' : '')} />
    </>
  )
}

function TombolNotif({ buka, setBuka }: { buka: boolean; setBuka: (b: boolean) => void }) {
  const { daftar, baru, dibaca, tandaiDibaca } = useNotifikasi()
  return (
    <>
      <button className="ibtn" title="Notifikasi" aria-label="Notifikasi" data-panel-tombol onClick={() => setBuka(!buka)}>
        <Ikon n="bell" />
        <span className="dotn" hidden={baru === 0} />
      </button>
      <Panel buka={buka} onTutup={() => setBuka(false)} label="Notifikasi">
        <div className="pop-h row-h">
          <span className="ttl">Notifikasi</span>
          {baru > 0 && (
            <button className="tiny" style={{ color: 'var(--brand)' }} onClick={tandaiDibaca}>
              Tandai sudah dibaca
            </button>
          )}
        </div>
        {daftar.length === 0 && <p className="tiny" style={{ padding: '10px 4px' }}>Tidak ada notifikasi. Semua aman. 👍</p>}
        {daftar.map((n) => (
          <button
            key={n.id}
            className={`notif ${dibaca.includes(n.id) ? '' : 'baru'}`}
            onClick={() => {
              if (n.ke) pergi(n.ke[0], n.ke[1])
              setBuka(false)
            }}
          >
            <span className="ic" style={{ background: n.warna }}>
              <Ikon n={n.ikon} />
            </span>
            <span style={{ minWidth: 0 }}>
              <b>{n.judul}</b>
              <small>{n.isi}</small>
            </span>
          </button>
        ))}
      </Panel>
    </>
  )
}

function TombolProfil({ buka, setBuka }: { buka: boolean; setBuka: (b: boolean) => void }) {
  const { session, logout, pendingCount } = useApp()
  const item = (ikon: string, warna: string, label: string, aksi: () => void) => (
    <button
      className="li"
      onClick={() => {
        setBuka(false)
        aksi()
      }}
    >
      <span className="ic" style={{ background: warna }}>
        <Ikon n={ikon} />
      </span>
      <span className="tx">
        <b>{label}</b>
      </span>
      <Ikon n="chev" className="chev" />
    </button>
  )
  return (
    <>
      <button className="avatar" aria-label="Profil" data-panel-tombol onClick={() => setBuka(!buka)}>
        {inisialNama(session?.nama)}
      </button>
      <Panel buka={buka} onTutup={() => setBuka(false)} label="Profil">
        <div className="pop-prof">
          <span className="avatar" style={{ width: 46, height: 46, fontSize: 16 }}>
            {inisialNama(session?.nama)}
          </span>
          <span>
            <b>{session?.nama}</b>
            <small>Petugas · masuk di HP ini</small>
          </span>
        </div>
        <div className="list">
          {item('grid', '#0A84FF', 'Ganti modul', () => pergi('portal'))}
          {item('gear', '#8E8E93', 'Pengaturan & brand', () => pergi('persediaan', 'set'))}
          {item('db', '#34C759', 'Database & migrasi', () => pergi('persediaan', 'database'))}
          {item(gelapAktif() ? 'sun' : 'moon', '#5856D6', gelapAktif() ? 'Mode terang' : 'Mode gelap', () => gantiTema(innerWidth - 40, 30))}
          {item('logout', '#FF3B30', 'Keluar', () => {
            if (pendingCount && !confirm(`Masih ada ${pendingCount} data belum dikirim. Data tetap aman di HP. Tetap keluar?`)) return
            void logout()
          })}
        </div>
      </Panel>
    </>
  )
}
