import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const DEMO = 'https://gymnivore.vercel.app'
const ABOUT = 'Your training and food in one app on your own server. Next weights for every set, calories from a photo, and it works offline.'

/** Only the public demo may be found by search engines and gets a link preview. Your own copy stays hidden. */
const demoPage: Plugin = {
  name: 'demo-page',
  transformIndexHtml: (html) => ({
    html: html.replace(/\s*<meta name="robots"[^>]*>/, ''),
    tags: [
      { tag: 'link', injectTo: 'head', attrs: { rel: 'canonical', href: `${DEMO}/` } },
      { tag: 'meta', injectTo: 'head', attrs: { name: 'description', content: ABOUT } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:type', content: 'website' } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:url', content: `${DEMO}/` } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:title', content: 'Gymnivore: training and food in one open source app' } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:description', content: ABOUT } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:image', content: `${DEMO}/preview.png` } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:image:width', content: '1200' } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:image:height', content: '630' } },
      { tag: 'meta', injectTo: 'head', attrs: { property: 'og:image:alt', content: 'Gymnivore with its Today and Food screens' } },
      { tag: 'meta', injectTo: 'head', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
    ],
  }),
}

export default defineConfig(({ mode }) => ({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    mode === 'demo' && demoPage,
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        name: 'Gymnivore',
        short_name: 'Gymnivore',
        description: 'Gymnivore: private training and food log',
        display: 'standalone',
        start_url: '/',
        background_color: '#07080a',
        theme_color: '#07080a',
        icons: [
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'], navigateFallbackDenylist: [/^\/api\//] },
    }),
  ],
  server: { watch: { ignored: ['**/android/**'] } },
  test: { include: ['src/**/*.test.ts', 'supabase/tests/*.test.ts', 'api/**/*.test.ts'] },
}))
