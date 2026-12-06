import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { AppProvider } from './lib/app'
import { applyBrandColor } from './lib/brand'
import { muatTema } from './lib/tema'
import { pasangPortalGlobal } from './modul/konteks'
import { muatAntrean } from './modul/antrean'
import { muatManifest } from './modul/registri'
import { daftarPersediaan } from './modul/bawaan/persediaan'
import { daftarSdm } from './modul/bawaan/sdm'
import { daftarWidgetBawaan } from './widget/bawaan'

muatTema()
applyBrandColor()
registerSW({ immediate: true })

// Portal: API global untuk modul komunitas, lalu modul & widget bawaan, lalu modul tambahan (public/modul/modul.json).
pasangPortalGlobal()
daftarPersediaan()
daftarSdm()
daftarWidgetBawaan()
void muatAntrean()
void muatManifest('/modul/modul.json', { diam: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
)
