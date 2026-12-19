import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['eHamyon_logo.jpg'],
      manifest: {
        name: 'eHamyon',
        short_name: 'eHamyon',
        description: 'Shaxsiy moliya boshqaruvi',
        theme_color: '#116B4B',
        background_color: '#F4F7F4',
        display: 'standalone',
        start_url: '/',
        lang: 'uz',
        icons: [
          { src: '/eHamyon_logo.jpg', sizes: '1024x1024', type: 'image/jpeg', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
})
