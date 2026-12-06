import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Branding diambil dari Environment Variables Vercel (awalan VITE_).
// Ganti nilainya di Vercel lalu Redeploy -> nama, warna & ikon aplikasi di HP ikut berubah.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const name = env.VITE_APP_NAME || 'Stock Opname'
  const tagline = env.VITE_APP_TAGLINE || 'Stock opname & mutasi gudang'
  const theme = env.VITE_THEME_COLOR || '#6F4E37'
  const logo = env.VITE_LOGO_FILE || 'logo.png'

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'brand-html',
        transformIndexHtml: (html: string) =>
          html
            .replaceAll('__APP_NAME__', name)
            .replaceAll('__APP_TAGLINE__', tagline)
            .replaceAll('__THEME__', theme)
            .replaceAll('__LOGO__', logo),
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [logo],
        // Manifest dibuat server (/api/manifest) dari tab Pengaturan, supaya nama & logo di layar HP bisa diganti dari aplikasi.
        manifest: false,
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
      }),
    ],
    define: {
      __APP_LOGO__: JSON.stringify('/' + logo),
    },
  }
})
