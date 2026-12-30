import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const target = process.env.MAL_API_ORIGIN || 'http://127.0.0.1:8000'
const proxy = {
  '/api': { target, rewrite: (path: string) => path.replace(/^\/api/, '') },
  '/media': { target },
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'mal-app-shell',
      apply: 'build',
      generateBundle(_, bundle) {
        const assets = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
          '/apple-touch-icon.png', '/cover.webp', ...Object.keys(bundle).filter(file => file.startsWith('assets/')).map(file => '/' + file)]
        const worker = readFileSync('worker.js', 'utf8')
        const version = createHash('sha256').update(worker + JSON.stringify(assets)).digest('hex').slice(0, 12)
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: worker.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets)),
        })
      },
    },
  ],
  server: { proxy },
  preview: { proxy },
})
