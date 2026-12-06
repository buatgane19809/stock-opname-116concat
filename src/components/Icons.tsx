// Ikon SVG kecil (tanpa library tambahan)
type P = { className?: string }
const base = (d: string) =>
  function Icon({ className = 'w-6 h-6' }: P) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
        <path d={d} />
      </svg>
    )
  }
export const IconScan = base('M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M18 8v8')
export const IconClipboard = base('M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1zM8 6H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-2M9 13l2 2 4-4')
export const IconIn = base('M12 3v12M7 10l5 5 5-5M5 21h14')
export const IconOut = base('M12 21V9M7 14l5-5 5 5M5 3h14')
export const IconCart = base('M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 7H6M10 21h.01M17 21h.01')
export const IconDoc = base('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6')
export const IconUser = base('M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z')
export const IconSync = base('M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M21 4v5h-5M3 20v-5h5')
export const IconTrash = base('M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3')
export const IconX = base('M6 6l12 12M18 6L6 18')
export const IconPrint = base('M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6z')
export const IconPlus = base('M12 5v14M5 12h14')
export const IconMinus = base('M5 12h14')
export const IconSearch = base('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3')
export const IconCloudOff = base('M3 3l18 18M17.6 17.6A4.5 4.5 0 0 0 18 9h-1.3A7 7 0 0 0 7.3 6.3M5 10a5 5 0 0 0 2 9.6h9')
export const IconCheck = base('M5 12l5 5L20 7')
export function IconWa({ className = 'w-6 h-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2c.2-.6.2-1.1.1-1.2l-.5-.3z" />
    </svg>
  )
}
export const IconMenu = base('M4 6h16M4 12h16M4 18h16')
export const IconBrush = base('M9.5 14.5L4 20M14 4l6 6-8.5 8.5a3 3 0 0 1-4.2 0l-1.8-1.8a3 3 0 0 1 0-4.2z')
export const IconChart = base('M4 20h16M7 16v-5M12 16V6M17 16v-8')
