export interface UpdateState {
  available: boolean
  version?: string
  isUpdating: boolean
  error?: string
  updatedVersion?: string
}

export type Notify = (state: Partial<UpdateState>) => void
const historyKey = 'mal:pwa:seen-releases:v1'

// The version comes from the running JS, not the waiting worker: download ≠ update.
// An untagged build establishes a baseline without ever inventing a release number.
export function recordRelease(storage: Storage, release: string): string | undefined {
  const serialized = storage.getItem(historyKey)
  let known: unknown = []
  if (serialized !== null) {
    try { known = JSON.parse(serialized) } catch { /* reset malformed history */ }
  }
  const seen = Array.isArray(known) ? known.filter((item): item is string => typeof item === 'string') : []
  if (release && seen.includes(release)) return
  if (serialized !== null && !release) return
  storage.setItem(historyKey, JSON.stringify(release ? [...seen, release] : seen))
  return serialized !== null && release ? release : undefined
}

export function observeUpdate(
  sw: ServiceWorkerContainer, page: Window, doc: Document, notify: Notify,
  onUnavailable?: () => void,
) {
  let alive = true
  let registration: ServiceWorkerRegistration | undefined
  let inFlight = false
  let lastCheck = -Infinity
  let current = sw.controller
  let candidate: ServiceWorker | null = null
  let dismissed: ServiceWorker | null = null
  let accepting: ServiceWorker | null = null
  let reloading = false
  let timeout: number | undefined
  let stopMetadata = () => {}
  let stopWatching = () => {}
  const fail = () => {
    if (!alive || reloading) return
    page.clearTimeout(timeout)
    accepting = null
    notify({ isUpdating: false, error: 'Не удалось применить обновление. Попробуйте ещё раз.' })
  }
  const reload = () => {
    if (!accepting || reloading || !alive || sw.controller !== accepting) return
    reloading = true
    page.clearTimeout(timeout)
    page.location.reload()
  }
  const offer = (worker: ServiceWorker) => {
    if (!alive || candidate === worker) return
    stopMetadata()
    candidate = worker
    notify({ available: dismissed !== worker, version: undefined, error: undefined })
    if (typeof MessageChannel === 'undefined') return
    const channel = new MessageChannel()
    let timer: number
    stopMetadata = () => { channel.port1.close(); page.clearTimeout(timer) }
    channel.port1.onmessage = ({ data }) => {
      if (alive && candidate === worker && typeof data?.release === 'string')
        notify({ version: data.release || undefined })
      stopMetadata()
    }
    timer = page.setTimeout(stopMetadata, 2000)
    try { worker.postMessage({ type: 'MAL_VERSION' }, [channel.port2]) }
    catch { stopMetadata() } // The generic update prompt still works.
  }
  const onController = () => {
    const next = sw.controller
    const previous = current
    current = next
    if (!next || next === previous) return
    if (accepting === next) { reload(); return }
    // A different tab activated this worker. Leave this tab's editor untouched.
    if (previous) offer(next)
  }
  const inspect = () => {
    if (!alive || !registration) return
    if (registration.waiting && (current || registration.active)) offer(registration.waiting)
    const worker = registration.installing
    if (!worker) return
    stopWatching()
    const changed = () => {
      if (worker.state === 'installed' && (current || (registration?.active && registration.active !== worker))) {
        offer(worker)
      }
      if (worker.state === 'redundant' && candidate === worker) {
        candidate = null
        stopMetadata()
        page.clearTimeout(timeout)
        accepting = null
        notify({ available: false, isUpdating: false, error: undefined, version: undefined })
      }
    }
    worker.addEventListener('statechange', changed)
    stopWatching = () => worker.removeEventListener('statechange', changed)
    changed()
  }
  const check = async () => {
    if (!alive || inFlight || Date.now() - lastCheck < 15_000) return
    inFlight = true
    lastCheck = Date.now()
    try {
      if (!registration) {
        const reg = await sw.register('/sw.js', { updateViaCache: 'none' })
        if (!alive) return
        registration = reg
        reg.addEventListener('updatefound', inspect)
      }
      inspect()
      await registration.update()
    } catch (error) {
      // A context that blocks registration entirely can still check HTTP metadata.
      // Never use that fallback when an existing worker controls the app's HTML.
      if (alive && !registration && !sw.controller && error instanceof DOMException &&
          ['SecurityError', 'NotSupportedError', 'InvalidStateError'].includes(error.name)) onUnavailable?.()
      // Transient network problems: retry on resume.
    }
    finally { inFlight = false }
  }
  const visible = () => { if (doc.visibilityState === 'visible') void check() }
  const online = () => { lastCheck = -Infinity; void check() }
  sw.addEventListener('controllerchange', onController)
  doc.addEventListener('visibilitychange', visible)
  page.addEventListener('focus', visible)
  page.addEventListener('pageshow', visible)
  page.addEventListener('online', online)
  void check()
  return {
    applyUpdate() {
      if (!alive || !candidate || accepting || reloading) return
      // A newer waiting worker may have replaced the one we offered.
      if (registration?.waiting && candidate !== registration.waiting) { offer(registration.waiting); return }
      accepting = candidate
      notify({ isUpdating: true, error: undefined })
      if (sw.controller === accepting) { reload(); return }
      timeout = page.setTimeout(fail, 15_000)
      try { accepting.postMessage({ type: 'MAL_APPLY' }) } catch { fail() }
    },
    dismissAvailable() {
      if (accepting) return
      dismissed = candidate
      notify({ available: false, error: undefined })
    },
    dispose() {
      alive = false
      page.clearTimeout(timeout)
      stopMetadata()
      stopWatching()
      registration?.removeEventListener('updatefound', inspect)
      sw.removeEventListener('controllerchange', onController)
      doc.removeEventListener('visibilitychange', visible)
      page.removeEventListener('focus', visible)
      page.removeEventListener('pageshow', visible)
      page.removeEventListener('online', online)
    },
  }
}
