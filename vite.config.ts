import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves a project site from https://<user>.github.io/<repo>/, not from "/".
// Without a matching `base`, the built JS/CSS are requested from the wrong URL (404) and the page stays blank.
// In GitHub Actions the repo name is detected automatically; set BASE_PATH to override
// (for example BASE_PATH=/ when you use a custom domain).
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1]
const isUserSite = repoName?.toLowerCase().endsWith('.github.io')
const base = process.env.BASE_PATH ?? (process.env.GITHUB_ACTIONS && repoName && !isUserSite ? `/${repoName}/` : '/')

// https://vite.dev/config/
export default defineConfig({
  base,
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
        lang: 'uz',
        icons: [
          { src: 'eHamyon_logo.jpg', sizes: '1024x1024', type: 'image/jpeg', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
})
