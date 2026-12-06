import { Component, type ReactNode } from 'react'
import { peringatan } from '../modul/peristiwa'

interface Props {
  /** Nama bagian, muncul di console supaya mudah dilacak. */
  nama: string
  children: ReactNode
  /** Tampilan pengganti. Bawaan: kotak kecil "Bagian ini gagal dimuat". */
  pengganti?: ReactNode
  /** Kunci reset: kalau berubah (mis. pindah halaman), coba tampilkan lagi. */
  kunci?: string
}
interface State {
  galat: boolean
}

/**
 * Penahan galat: kalau satu widget / halaman / modul error,
 * hanya bagian itu yang diganti kotak kecil, aplikasi lain tetap jalan.
 */
export default class PenahanGalat extends Component<Props, State> {
  state: State = { galat: false }

  static getDerivedStateFromError(): State {
    return { galat: true }
  }

  componentDidCatch(e: unknown) {
    peringatan(`${this.props.nama} error`, e)
  }

  componentDidUpdate(prev: Props) {
    if (this.state.galat && prev.kunci !== this.props.kunci) this.setState({ galat: false })
  }

  render() {
    if (!this.state.galat) return this.props.children
    if (this.props.pengganti !== undefined) return this.props.pengganti
    return (
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontWeight: 600 }}>Bagian ini gagal dimuat</div>
        <div style={{ fontSize: 13, color: 'var(--ink3)', marginTop: 4 }}>
          Bagian lain tetap bisa dipakai.{' '}
          <button className="btn" style={{ marginLeft: 6 }} onClick={() => this.setState({ galat: false })}>
            Coba lagi
          </button>
        </div>
      </div>
    )
  }
}
