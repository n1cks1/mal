import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const target = process.env.MAL_API_ORIGIN || 'http://127.0.0.1:8000'
const proxy = {
  '/api': { target, rewrite: (path: string) => path.replace(/^\/api/, '') },
  '/media': { target },
}

const rawRelease = process.env.MAL_RELEASE_VERSION || ''
const release = rawRelease.replace(/^v/, '')
const number = '(?:0|[1-9][0-9]*)'
const identifier = '(?:' + number + '|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)'
const semver = new RegExp('^' + [number, number, number].join('[.]')
  + '(?:-' + identifier + '(?:[.]' + identifier + ')*)?(?:[+][0-9A-Za-z-]+(?:[.][0-9A-Za-z-]+)*)?$')
if (rawRelease && !semver.test(release)) {
  throw new Error('MAL_RELEASE_VERSION must be a SemVer release tag, e.g. v1.2.3')
}

export default defineConfig({
  define: { __MAL_RELEASE_VERSION__: JSON.stringify(release) },
  plugins: [
    react(),
    {
      name: 'mal-app-shell',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const index = bundle['index.html']
          if (!index || index.type !== 'asset') throw new Error('Missing built index.html')
          const worker = readFileSync('worker.js', 'utf8')
          const publicPaths = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png',
            'apple-touch-icon.png', 'cover.webp']
          const assets = [...publicPaths, ...Object.keys(bundle).filter(file => file.startsWith('assets/'))]
            .sort().map(file => '/' + file)
          const hash = createHash('sha256').update(worker).update(index.source)
            .update(release).update(JSON.stringify(assets))
          for (const file of publicPaths) hash.update(readFileSync('public/' + file))
          const version = hash.digest('hex').slice(0, 16)
          // Identify the exact generated page/bundle, including untagged builds.
          const page = String(index.source).replace('</head>', '<meta name="mal-build" content="' + version + '"></head>')
          index.source = page
          const shell = '/assets/shell-' + version + '.html'
          this.emitFile({ type: 'asset', fileName: shell.slice(1), source: page })
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({ build: version, release }),
          })
          this.emitFile({
            type: 'asset', fileName: 'sw.js',
            source: worker.replace('__VERSION__', version)
              .replace('__SHELL__', JSON.stringify(shell))
              .replace('__RELEASE__', JSON.stringify(release))
              .replace('__ASSETS__', JSON.stringify([...assets, shell])),
          })
        },
      },
    },
  ],
  server: { proxy },
  preview: { proxy },
})
