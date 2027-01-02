import type { Notify } from './observeUpdate'

interface Build {
  build: string
  release: string
}

function isBuild(value: unknown): value is Build {
  return typeof value === 'object' && value !== null &&
    'build' in value && typeof value.build === 'string' && /^[a-f0-9]{16}$/.test(value.build) &&
    'release' in value && typeof value.release === 'string' &&
    (value.release === '' || /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.+-]+)?$/.test(value.release))
}

// No Secure Context means no Service Worker (e.g. an HTTP IP on iOS).
// The fingerprint identifies the currently rendered HTML and its hashed bundles;
// only a fresh, valid metadata response can advertise a different build.
export function observeHttpUpdate(currentBuild: string, page: Window, doc: Document, notify: Notify) {
  let alive = true
  let pending: Promise<Build | undefined> | undefined
  let abort: AbortController | undefined
  let lastCheck = -Infinity
  let candidate: Build | undefined
  let dismissed: string | undefined
  let applying = false
  let reloading = false

  const read = () => {
    if (pending) return pending
    const controller = new AbortController()
    abort = controller
    const timeout = page.setTimeout(() => controller.abort(), 8_000)
    pending = Promise.resolve().then(async () => {
      try {
        const response = await page.fetch('/version.json', { cache: 'no-store', signal: controller.signal })
        if (!response.ok) return
        const data: unknown = await response.json()
        if (isBuild(data)) return data
      } catch { /* An offline or incomplete response says nothing about availability. */ }
      finally {
        page.clearTimeout(timeout)
        pending = undefined
        abort = undefined
      }
    })
    return pending
  }

  const offer = (next: Build) => {
    if (next.build === currentBuild) {
      candidate = undefined
      notify({ available: false, error: undefined, version: undefined })
      return
    }
    candidate = next
    notify({ available: dismissed !== next.build, error: undefined, version: next.release || undefined })
  }

  const check = async () => {
    if (!/^[a-f0-9]{16}$/.test(currentBuild) || !alive || applying || reloading || pending || Date.now() - lastCheck < 15_000) return
    lastCheck = Date.now()
    const next = await read()
    if (alive && !applying && !reloading && next) offer(next)
  }
  const visible = () => { if (doc.visibilityState === 'visible') void check() }
  const online = () => { lastCheck = -Infinity; void check() }
  doc.addEventListener('visibilitychange', visible)
  page.addEventListener('focus', visible)
  page.addEventListener('pageshow', visible)
  page.addEventListener('online', online)
  void check()

  return {
    async applyUpdate() {
      if (!alive || applying || reloading || !candidate) return
      applying = true
      notify({ isUpdating: true, error: undefined })
      const expected = candidate
      const next = await read()
      if (!alive) return
      applying = false
      if (!next) {
        notify({ isUpdating: false, error: 'Не удалось проверить обновление. Попробуйте ещё раз.' })
        return
      }
      if (next.build !== expected.build) {
        // Another deployment/rollback happened: offer the confirmed target instead.
        offer(next)
        notify({ isUpdating: false })
        return
      }
      reloading = true
      page.location.reload()
    },
    dismissAvailable() {
      if (applying || reloading) return
      dismissed = candidate?.build
      notify({ available: false, error: undefined })
    },
    dispose() {
      alive = false
      abort?.abort()
      doc.removeEventListener('visibilitychange', visible)
      page.removeEventListener('focus', visible)
      page.removeEventListener('pageshow', visible)
      page.removeEventListener('online', online)
    },
  }
}
