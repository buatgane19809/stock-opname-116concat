import { useApp } from '../lib/app'

/** Pesan singkat di atas layar (toast). */
export function Toasts() {
  const { toasts } = useApp()
  const t = toasts[toasts.length - 1]
  return (
    <div className={`toast glass print:hidden ${t ? 'show' : ''}`} role="status" aria-live="polite" style={t?.tone === 'err' ? { color: 'var(--red)' } : undefined}>
      {t && (
        <>
          <span aria-hidden>{t.tone === 'err' ? '⚠️' : t.tone === 'ok' ? '✅' : 'ℹ️'}</span>
          <span>{t.text}</span>
        </>
      )}
    </div>
  )
}
