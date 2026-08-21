import { existsSync, readFileSync } from 'node:fs'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const localCertificate = existsSync('.cert/cert.pem') && existsSync('.cert/key.pem')
  return {
    plugins: [
      react(),
      mode === 'https' && !localCertificate && basicSsl(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
        manifest: {
          id: '/',
          name: 'CifrAI Lab',
          short_name: 'CifrAI Lab',
          description: 'Laboratório local de análise musical em tempo real.',
          theme_color: '#0a0f1c',
          background_color: '#0a0f1c',
          display: 'standalone',
          start_url: '/',
          orientation: 'any',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          ],
        },
        workbox: {
          navigateFallback: '/index.html',
          globPatterns: ['**/*.{js,css,html,png,ico}'],
        },
      }),
    ],
    server: mode === 'https' && localCertificate ? {
      https: {
        cert: readFileSync('.cert/cert.pem'),
        key: readFileSync('.cert/key.pem'),
      },
    } : undefined,
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
