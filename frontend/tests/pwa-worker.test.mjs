import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const src = readFileSync(new URL('../worker.js', import.meta.url), 'utf8')
  .replace('__VERSION__', 'next').replace('__RELEASE__', '"1.2.0"')
  .replace('__SHELL__', '"/assets/shell-next.html"')
  .replace('__ASSETS__', '["/assets/shell-next.html","/assets/app-next.js"]')

function workerFixture() {
  const handlers = {}, keys = ['mal-shell-oldest', 'mal-shell-old', 'mal-shell-next', 'mal-shell-future', 'other']
  const requests = [], deleted = [], windows = []
  let fail = false, applying = 0, claimed = 0
  const stores = new Map([
    ['mal-shell-next', new Map([['/assets/shell-next.html', 'ready HTML']])],
    ['mal-shell-old', new Map([['/assets/old.js', 'old bundle']])],
  ])
  const self = {
    location: { origin: 'https://test.invalid' },
    clients: { claim() { claimed++ }, matchAll: async () => windows },
    skipWaiting() { applying++ }, addEventListener(name, fn) { handlers[name] = fn },
  }
  vm.runInNewContext(src, { self, URL, Request: class {
    constructor(url, options) { this.url = url; this.cache = options.cache }
  }, fetch: async () => 'network', caches: {
    keys: async () => [...keys], delete: async k => deleted.push(k),
    async open(k) {
      return {
        async addAll(items) { requests.push(...items); if (fail) throw Error('partial build') },
        async match(req) {
          const key = typeof req === 'string' ? req : new URL(req.url).pathname
          return stores.get(k)?.get(key)
        },
      }
    },
  } })
  function route(path, mode = 'same-origin', method = 'GET') {
    let reply, gc
    handlers.fetch({ request: { url: 'https://test.invalid' + path, method, mode },
      resultingClientId: 'new-page', respondWith(p) { reply = p }, waitUntil(p) { gc = p } })
    return { reply, gc }
  }
  function lifecycle(name, options = {}) {
    let promise
    handlers[name]({ ...options, waitUntil(p) { promise = p } })
    return promise
  }
  return { requests, deleted, windows, route, lifecycle,
    setFail(value) { fail = value }, counts: () => [applying, claimed] }
}

test('install revalidates the full named shell and aborts on precache error; no implicit skipWaiting', async () => {
  const f = workerFixture()
  await f.lifecycle('install')
  assert.deepEqual(f.requests.map(r => [r.url, r.cache]), [
    ['/assets/shell-next.html', 'reload'], ['/assets/app-next.js', 'reload'],
  ])
  f.setFail(true)
  await assert.rejects(f.lifecycle('install'), /partial build/)
  await f.lifecycle('activate')
  assert.deepEqual(f.counts(), [0, 1])
  await f.lifecycle('message', { data: { type: 'MAL_APPLY' } })
  assert.deepEqual(f.counts(), [1, 1])
})

test('old assets survive while another tab is open; later GC never deletes a future install', async () => {
  const f = workerFixture()
  f.windows.push({ id: 'existing-page' })
  const { reply, gc } = f.route('/list', 'navigate')
  assert.equal(await reply, 'ready HTML')
  await gc
  assert.deepEqual(f.deleted, [])
  assert.equal(await f.route('/assets/old.js').reply, 'old bundle')
  f.windows.pop()
  await f.route('/', 'navigate').gc
  assert.deepEqual(f.deleted, ['mal-shell-oldest'])
})

test('API and media are never intercepted, including navigations and writes', () => {
  const f = workerFixture()
  for (const path of ['/api', '/api/list?id=2', '/media/avatar.png', '/version.json']) {
    assert.equal(f.route(path).reply, undefined)
    assert.equal(f.route(path, 'navigate').reply, undefined)
  }
  assert.equal(f.route('/assets/app-next.js', 'cors', 'POST').reply, undefined)
})
