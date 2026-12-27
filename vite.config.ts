import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The staging copy has its own name, so the two are never mixed up on a home screen.
const name = process.env.CLOUDFLARE_ENV === 'staging' ? 'Test shelf' : 'Bookshelf'
process.env.VITE_APP_NAME = name

export default defineConfig({
  plugins: [
    react(),
    // Browser tests keep their own database, so they never touch your local shelf.
    cloudflare(process.env.E2E ? { persistState: { path: '.wrangler/e2e' } } : {}),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name,
        short_name: name,
        description: 'The books you’re reading, want to read and have read.',
        id: '/',
        start_url: '/',
        display: 'standalone',
        background_color: '#E9A58B',
        theme_color: '#E9A58B',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/api\/books\/[^/]+\/cover\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'covers', expiration: { maxEntries: 1500 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
})
