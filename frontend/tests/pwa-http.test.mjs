import test from 'node:test'
import assert from 'node:assert/strict'
import { observeHttpUpdate } from '../src/pwa/observeHttpUpdate.ts'

const current = '0123456789abcdef'
const next = 'fedcba9876543210'

function fixture() {
  let metadata = { build: current, release: '1.0.0' }
  let online = true, status = 200
  let reloads = 0, requests = 0
  const page = Object.assign(new EventTarget(), {
    setTimeout, clearTimeout, location: { reload() { reloads++ } },
    async fetch(url, opts) {
      assert.equal(url, '/version.json'); assert.equal(opts.cache, 'no-store')
      requests++
      if (!online) throw Error('offline')
      return { ok: status === 200, json: async () => metadata }
    },
  })
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const state = { available: false, isUpdating: false }
  const obs = observeHttpUpdate(current, page, doc, patch => Object.assign(state, patch))
  const tick = () => new Promise(resolve => setImmediate(resolve))
  return {
    obs, page, state, tick,
    serve(value, code = 200) { metadata = value; status = code },
    setOnline(value) { online = value },
    async resume() { page.dispatchEvent(new Event('online')); await tick() },
    counts: () => ({ reloads, requests }),
  }
}

test('metadata fallback shows only a different valid build and no automatic reload', async () => {
  const f = fixture()
  try {
    await f.tick()
    assert.equal(f.state.available, false)
    f.page.dispatchEvent(new Event('focus')); await f.tick()
    assert.equal(f.counts().requests, 1)
    f.serve({ build: next, release: '2.0.0' })
    await f.resume()
    assert.equal(f.state.available, true)
    assert.equal(f.state.version, '2.0.0')
    assert.equal(f.counts().reloads, 0)
    await Promise.all([f.obs.applyUpdate(), f.obs.applyUpdate()])
    assert.equal(f.counts().reloads, 1)
    assert.equal(f.state.updatedVersion, undefined) // Only the new bundle may announce success.
  } finally { f.obs.dispose() }
})

test('fallback rejects offline, non-200, malformed responses; validates again before reload', async () => {
  const f = fixture()
  try {
    await f.tick()
    f.serve({ build: next, release: '2.0.0' }, 503)
    await f.resume()
    assert.equal(f.state.available, false)
    f.serve({ build: 'not-build-metadata', release: '2.0.0' })
    await f.resume()
    assert.equal(f.state.available, false)
    f.setOnline(false); await f.resume()
    assert.equal(f.state.available, false)
    f.setOnline(true); f.serve({ build: next, release: '' })
    await f.resume()
    assert.equal(f.state.available, true); assert.equal(f.state.version, undefined)
    f.setOnline(false); await f.obs.applyUpdate()
    assert.ok(f.state.error); assert.equal(f.state.isUpdating, false)
    assert.equal(f.counts().reloads, 0); assert.equal(f.state.updatedVersion, undefined)
    f.setOnline(true); await f.obs.applyUpdate()
    assert.equal(f.counts().reloads, 1)
  } finally { f.obs.dispose() }
})

test('metadata changed between prompt and click; rollback to current hides stale prompt', async () => {
  const f = fixture()
  try {
    f.serve({ build: next, release: '2.0.0' }); await f.resume()
    f.obs.dismissAvailable()
    await f.resume(); assert.equal(f.state.available, false)
    f.serve({ build: 'aaaa1111bbbb2222', release: '3.0.0' }); await f.resume()
    assert.equal(f.state.available, true)
    f.serve({ build: current, release: '1.0.0' })
    await f.obs.applyUpdate()
    assert.equal(f.state.available, false); assert.equal(f.counts().reloads, 0)
  } finally { f.obs.dispose() }
})
