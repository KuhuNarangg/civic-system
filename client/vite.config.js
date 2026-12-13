import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'NagarSetu — Citizen Grievance Portal',
        short_name: 'NagarSetu',
        description: 'Report civic issues, track resolution, and view your city live.',
        theme_color: '#0f766e',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          // SVG works in modern browsers; drop in 192/512 PNGs for full install criteria.
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/complaints'),
            handler: 'NetworkFirst',
            options: { cacheName: 'api-complaints', expiration: { maxEntries: 50, maxAgeSeconds: 86400 } }
          },
          {
            urlPattern: ({ url }) => url.hostname.includes('tile') || url.hostname.includes('arcgisonline'),
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', expiration: { maxEntries: 300, maxAgeSeconds: 604800 } }
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    // If 5173 is busy, Vite will auto-pick 5174/5175 etc.
    // The backend's CORS is configured to allow any localhost:* origin.
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      },
      // Socket.io (websocket) — proxy so same-origin connects work in dev.
      '/socket.io': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        ws: true
      }
    }
  },
  // Vitest config (consumed by `npm test`; ignored by the dev/build server).
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    css: true,
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/main.jsx', 'src/**/*.test.{js,jsx}', 'src/test/**']
    }
  }
});
