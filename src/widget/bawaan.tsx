// Widget Info Cepat bawaan. Semua memakai API sumber terbuka tanpa kunci API.
// Pola tiap widget: ambil data (API) -> tampilkan (UI). Dimuat malas oleh WidgetKartu.
import { useCallback, useEffect, useState } from 'react'
import { ambilJSON, toast } from '../modul/konteks'
import { daftarWidget } from '../modul/registri'

// ---------------- helper ----------------
function Kerangka({ n = 3 }: { n?: number }) {
  return (
    <div style={{ marginTop: 'auto' }}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skel" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  )
}
function Gagal({ sumber, ulang }: { sumber: string; ulang: () => void }) {
  return (
    <div style={{ marginTop: 'auto' }}>
      <p className="wsub">Tidak bisa memuat data {sumber}.</p>
      <button className="btn" style={{ height: 28, fontSize: 12, marginTop: 8 }} onClick={ulang}>
        Coba lagi
      </button>
    </div>
  )
}
/** Ambil data sekali, dengan status memuat & gagal. */
/** Tolak jawaban API yang bentuknya tidak sesuai, supaya widget tampil "gagal" bukan error. */
function wajib<T>(d: T, ok: boolean): T {
  if (!ok) throw new Error('Format data tidak dikenal')
  return d
}

function useData<T>(ambil: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [gagal, setGagal] = useState(false)
  const [n, setN] = useState(0)
  useEffect(() => {
    let hidup = true
    setGagal(false)
    ambil()
      .then((d) => hidup && setData(d))
      .catch(() => hidup && setGagal(true))
    return () => {
      hidup = false
    }
  }, [ambil, n])
  return { data, gagal, ulang: () => setN((x) => x + 1) }
}

// ---------------- Cuaca (Open-Meteo) ----------------
const WMO = (c: number): [string, string] =>
  c === 0 ? ['☀️', 'Cerah'] : c <= 2 ? ['🌤️', 'Cerah berawan'] : c === 3 ? ['☁️', 'Berawan'] : c <= 48 ? ['🌫️', 'Berkabut'] : c <= 57 ? ['🌦️', 'Gerimis'] : c <= 67 ? ['🌧️', 'Hujan'] : c <= 77 ? ['🌨️', 'Salju'] : c <= 82 ? ['🌧️', 'Hujan lebat'] : ['⛈️', 'Badai petir']

interface Lokasi {
  lat: number
  lon: number
  nama: string
}
interface DataCuaca {
  current: { temperature_2m: number; weather_code: number; relative_humidity_2m: number; wind_speed_10m: number }
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; precipitation_probability_max: number[] }
}
const LOKASI_BAWAAN: Lokasi = { lat: -6.2, lon: 106.85, nama: 'Jakarta' }
const bacaLokasi = (): Lokasi => {
  try {
    return JSON.parse(localStorage.getItem('portal:lokasi') || 'null') ?? LOKASI_BAWAAN
  } catch {
    return LOKASI_BAWAAN
  }
}

function Cuaca() {
  const [lok, setLok] = useState<Lokasi>(bacaLokasi)
  const ambil = useCallback(
    () =>
      ambilJSON<DataCuaca>(
        `https://api.open-meteo.com/v1/forecast?latitude=${lok.lat}&longitude=${lok.lon}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=4`,
      ).then((d) => wajib(d, typeof d?.current?.temperature_2m === 'number' && Array.isArray(d?.daily?.time))),
    [lok],
  )
  const { data, gagal, ulang } = useData(ambil)
  const lokasiku = () => {
    if (!navigator.geolocation) return toast('Lokasi tidak didukung HP ini')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const l = { lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), nama: 'Lokasimu' }
        localStorage.setItem('portal:lokasi', JSON.stringify(l))
        setLok(l)
      },
      () => toast('Izin lokasi ditolak, memakai Jakarta'),
      { timeout: 8000 },
    )
  }
  const hari = (t: string) => new Date(t + 'T00:00').toLocaleDateString('id-ID', { weekday: 'short' })
  const hj = data?.daily.precipitation_probability_max[0] ?? 0
  return (
    <>
      <div className="wh">
        <span>Cuaca · {lok.nama}</span>
        <button className="badge" style={{ background: 'rgba(255,255,255,.85)' }} onClick={lokasiku}>
          📍 Lokasiku
        </button>
      </div>
      {gagal ? (
        <Gagal sumber="Open-Meteo" ulang={ulang} />
      ) : !data ? (
        <Kerangka n={3} />
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 'auto' }}>
            <div className="wbig">{Math.round(data.current.temperature_2m)}°</div>
            <div style={{ paddingBottom: 6 }}>
              <div className="wico">{WMO(data.current.weather_code)[0]}</div>
              <div className="wsub">{WMO(data.current.weather_code)[1]}</div>
            </div>
          </div>
          <div className="wsub">
            Lembap {data.current.relative_humidity_2m}% · Angin {Math.round(data.current.wind_speed_10m)} km/j · Hujan {hj}%
          </div>
          <div className="fc">
            {data.daily.time.slice(1).map((t, i) => (
              <div key={t}>
                {hari(t)}
                <b>
                  {WMO(data.daily.weather_code[i + 1])[0]} {Math.round(data.daily.temperature_2m_max[i + 1])}°
                </b>
              </div>
            ))}
          </div>
          {hj >= 60 && <div className="hint">☔ Peluang hujan tinggi. Pengiriman barang bisa terlambat.</div>}
        </>
      )}
      <div className="src">
        Data:{' '}
        <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer">
          Open-Meteo
        </a>{' '}
        (sumber terbuka)
      </div>
    </>
  )
}

// ---------------- Jam operasional ----------------
function Jam() {
  const [n, setN] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setN(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  const buka = Number(localStorage.getItem('portal:jamBuka') ?? 8)
  const tutupJ = Number(localStorage.getItem('portal:jamTutup') ?? 22)
  const pos = (n.getHours() + n.getMinutes() / 60 - buka) / (tutupJ - buka)
  const sedangBuka = pos >= 0 && pos <= 1
  const pct = Math.max(0, Math.min(1, pos))
  const tz = -n.getTimezoneOffset() / 60
  const zona = tz === 7 ? 'WIB' : tz === 8 ? 'WITA' : tz === 9 ? 'WIT' : `UTC${tz >= 0 ? '+' : ''}${tz}`
  const dua = (x: number) => String(x).padStart(2, '0')
  return (
    <>
      <div className="wh">
        <span className="muted">Jam operasional</span>
        <span className={`chip ${sedangBuka ? 'ok' : ''}`}>{sedangBuka ? 'Buka' : 'Tutup'}</span>
      </div>
      <div className="wbig">
        {dua(n.getHours())}.{dua(n.getMinutes())}
        <span style={{ fontSize: 20, color: 'var(--ink3)' }}>:{dua(n.getSeconds())}</span>
      </div>
      <div className="wsub muted">
        {n.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })} · {zona}
      </div>
      <div className="track" style={{ marginTop: 14, flex: 'none' }}>
        <i style={{ width: `${pct * 100}%` }} />
      </div>
      <div className="row-h tiny" style={{ marginTop: 6 }}>
        <span>{dua(buka)}.00</span>
        <span>{Math.round(pct * 100)}% berjalan</span>
        <span>{dua(tutupJ)}.00</span>
      </div>
    </>
  )
}

// ---------------- Libur nasional (Nager.Date) ----------------
interface Libur {
  date: string
  localName: string
}
const ambilLibur = () =>
  ambilJSON<Libur[]>('https://date.nager.at/api/v3/NextPublicHolidays/ID').then((d) => wajib(d, Array.isArray(d)))
const tglPendek = (t: string) => new Date(t + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })

function LiburNasional() {
  const { data, gagal, ulang } = useData(ambilLibur)
  const h = data?.[0]
  const sisa = h ? Math.ceil((new Date(h.date + 'T00:00').getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5) : 0
  return (
    <>
      <div className="wh">
        <span className="muted">Libur nasional</span>
        <span className="badge">🇮🇩</span>
      </div>
      {gagal ? (
        <Gagal sumber="Nager.Date" ulang={ulang} />
      ) : !h ? (
        <Kerangka n={3} />
      ) : (
        <>
          <div className="wbig">
            {sisa}
            <span style={{ fontSize: 14, letterSpacing: 0, color: 'var(--ink2)', marginLeft: 6 }}>hari lagi</span>
          </div>
          <div className="wsub">
            <b style={{ fontWeight: 500 }}>{h.localName}</b> · {tglPendek(h.date)}
          </div>
          <div style={{ marginTop: 10 }}>
            {data!.slice(1, 3).map((x) => (
              <div key={x.date + x.localName} className="wl">
                <span>{x.localName}</span>
                <span className="muted">{tglPendek(x.date)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="src" style={{ marginTop: 'auto', paddingTop: 8 }}>
        Data:{' '}
        <a href="https://date.nager.at" target="_blank" rel="noopener noreferrer">
          Nager.Date
        </a>{' '}
        (sumber terbuka)
      </div>
    </>
  )
}

// ---------------- Kurs (Frankfurter) ----------------
interface Kurs {
  date: string
  rates: Record<string, number>
}
const ambilKurs = () =>
  ambilJSON<Kurs>('https://api.frankfurter.app/latest?from=IDR&to=USD,EUR,SGD,CNY').then((d) =>
    wajib(d, !!d && typeof d.rates === 'object' && d.rates !== null),
  )

function KursHariIni() {
  const { data, gagal, ulang } = useData(ambilKurs)
  const r = (k: string) => (data?.rates[k] ? Math.round(1 / data.rates[k]).toLocaleString('id-ID') : '-')
  return (
    <>
      <div className="wh">
        <span className="muted">Kurs hari ini</span>
        <span className="chip">IDR</span>
      </div>
      {gagal ? (
        <Gagal sumber="Frankfurter" ulang={ulang} />
      ) : !data ? (
        <Kerangka n={4} />
      ) : (
        <>
          <div className="wbig" style={{ fontSize: 40 }}>
            {r('USD')}
          </div>
          <div className="wsub muted">Rupiah per 1 Dolar AS</div>
          <div style={{ marginTop: 10 }}>
            {['EUR', 'SGD', 'CNY'].map((k) => (
              <div key={k} className="wl">
                <span>1 {k}</span>
                <span>Rp{r(k)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="src" style={{ marginTop: 'auto', paddingTop: 8 }}>
        Data:{' '}
        <a href="https://frankfurter.dev" target="_blank" rel="noopener noreferrer">
          Frankfurter
        </a>
        {data ? ` · ${data.date}` : ''}
      </div>
    </>
  )
}

export function daftarWidgetBawaan() {
  const malam = () => {
    const j = new Date().getHours()
    return j >= 18 || j < 6
  }
  daftarWidget({ id: 'wCuaca', judul: 'Cuaca', kelas: `mesh ${malam() ? 'g-night' : 'g-sky'} wcard`, urutan: 10, komponen: Cuaca })
  daftarWidget({ id: 'wJam', judul: 'Jam operasional', kelas: 'card wcard glass', urutan: 20, komponen: Jam })
  daftarWidget({ id: 'wLibur', judul: 'Libur nasional', kelas: 'card wcard glass', urutan: 30, komponen: LiburNasional })
  daftarWidget({ id: 'wKurs', judul: 'Kurs hari ini', kelas: 'card wcard glass', urutan: 40, komponen: KursHariIni })
}
