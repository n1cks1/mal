import test from 'node:test'
import assert from 'node:assert/strict'
import { observeUpdate, recordRelease } from '../src/pwa/observeUpdate.ts'

function fixture(controlled = true) {
  const page = new EventTarget()
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const worker = () => Object.assign(new EventTarget(), {
    state: 'installed', applies: 0,
    postMessage({type}, ports) {
      if (type === 'MAL_APPLY') this.applies++
      if (type === 'MAL_VERSION') { ports[0].postMessage({ release: '2.0.0' }); ports[0].close() }
    },
  })
  const original = controlled ? worker() : null
  let reloads = 0, checks = 0, registrations = 0
  Object.assign(page, { setTimeout, clearTimeout, location: { reload() { reloads++ } } })
  const reg = Object.assign(new EventTarget(), {
    active: original, waiting: null, installing: null, async update() { checks++ },
  })
  const sw = Object.assign(new EventTarget(), {
    controller: original, async register(url, options) {
      assert.equal(url, '/sw.js'); assert.equal(options.updateViaCache, 'none'); registrations++
      return reg
    },
  })
  const state = { available: false, isUpdating: false }
  const obs = observeUpdate(sw, page, doc, patch => Object.assign(state, patch))
  const tick = () => new Promise(resolve => setImmediate(resolve))
  return { page, doc, worker, reg, sw, obs, state, tick,
    counts: () => ({ reloads, checks, registrations }),
    activate(w) { reg.waiting = null; reg.active = sw.controller = w; sw.dispatchEvent(new Event('controllerchange')) },
  }
}

test('first install and focus bursts are silent; teardown removes listeners', async () => {
  const f = fixture(false)
  await f.tick()
  const w = f.worker()
  f.reg.installing = w; f.reg.dispatchEvent(new Event('updatefound'))
  f.activate(w)
  f.page.dispatchEvent(new Event('focus')); f.doc.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(f.counts(), { reloads: 0, checks: 1, registrations: 1 })
  assert.equal(f.state.available, false)
  f.obs.dispose()
  f.page.dispatchEvent(new Event('online')); await f.tick()
  assert.equal(f.counts().checks, 1)
})

test('waiting on launch: no forced reload, duplicate clicks apply and reload once', async () => {
  const f = fixture(), w = f.worker()
  f.reg.waiting = w
  try {
    await f.tick()
    assert.equal(f.state.available, true)
    assert.equal(f.counts().reloads, 0)
    f.obs.applyUpdate(); f.obs.applyUpdate()
    assert.equal(w.applies, 1); assert.equal(f.state.isUpdating, true)
    f.activate(w); f.activate(w); f.obs.applyUpdate()
    assert.equal(f.counts().reloads, 1)
  } finally { f.obs.dispose() }
})

test('another tab activating shows an option but never reloads this window', async () => {
  const f = fixture(), w = f.worker()
  try {
    await f.tick()
    f.activate(w)
    assert.equal(f.state.available, true); assert.equal(f.counts().reloads, 0)
    f.obs.dismissAvailable(); assert.equal(f.state.available, false)
  } finally { f.obs.dispose() }
})

test('postMessage failure is retryable, and does not report success', async () => {
  const f = fixture(), w = f.worker()
  f.reg.waiting = w
  try {
    await f.tick()
    w.postMessage = () => { throw Error('worker went away') }
    f.obs.applyUpdate()
    assert.equal(f.state.isUpdating, false); assert.ok(f.state.error)
    assert.equal(f.state.updatedVersion, undefined); assert.equal(f.counts().reloads, 0)
  } finally { f.obs.dispose() }
})

test('announce each actual tagged release once, never a fresh install or untagged build', () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  assert.equal(recordRelease(storage, '1.0.0'), undefined)
  assert.equal(recordRelease(storage, ''), undefined)
  assert.equal(recordRelease(storage, '2.0.0'), '2.0.0')
  assert.equal(recordRelease(storage, '2.0.0'), undefined)
  assert.equal(recordRelease(storage, '1.0.0'), undefined)
  values.clear()
  assert.equal(recordRelease(storage, ''), undefined)
  assert.equal(recordRelease(storage, '1.0.0'), '1.0.0')
})
