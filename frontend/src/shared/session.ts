import { useEffect, useSyncExternalStore } from 'react'

const tokenKey = 'mal.token'
const activityKey = 'mal.activity'
const interval = 15 * 60_000
const listeners = new Set<() => void>()
let expired = false
let pending: Promise<void> | undefined
let activityPending = false

export function token() {
  return localStorage.getItem(tokenKey)
}

function account(jwt: string | null): number | undefined {
  if (!jwt) return
  try {
    const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const id = Number(JSON.parse(atob(payload)).sub)
    if (Number.isSafeInteger(id) && id > 0) return id
  } catch {
    return
  }
}

export function authenticated() {
  return account(token()) !== undefined
}

function showPrompt(value: boolean) {
  expired = value
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useReauthentication() {
  return useSyncExternalStore(subscribe, () => expired)
}

async function authRequest(path: string, body?: unknown) {
  let response: Response
  try {
    response = await fetch('/api/auth/' + path, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Нет связи с сервером. Проверьте подключение.')
  }
  if (path === 'refresh' && response.status === 401) {
    showPrompt(true)
    throw new Error('Сессия истекла')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.detail || 'Не удалось обновить сессию. Попробуйте ещё раз.')
  }
  if (response.status !== 204) {
    const result: {access_token: string} = await response.json()
    localStorage.setItem(tokenKey, result.access_token)
  }
}

async function withSessionLock(task: () => Promise<void>): Promise<void> {
  return navigator.locks ? navigator.locks.request('mal.session', task) : task()
}

export async function login(username: string, password: string, resume = false) {
  const expected_user_id = resume ? account(token()) : undefined
  if (resume && !expected_user_id) throw new Error('Войдите в аккаунт заново')
  await withSessionLock(async () => {
    await authRequest('login', {username, password, expected_user_id})
    localStorage.setItem(activityKey, String(Date.now()))
    showPrompt(false)
  })
}

export async function revokeSession() {
  await withSessionLock(async () => {
    await authRequest('logout')
    localStorage.removeItem(tokenKey)
    localStorage.removeItem(activityKey)
  })
}

export async function refreshSession(previous: string, active = false) {
  const user_id = account(previous)
  if (!user_id || expired) throw new Error('Сессия истекла')
  if (pending) {
    if (!active || activityPending) return pending
    await pending
    return refreshSession(previous, true)
  }
  activityPending = active
  pending = withSessionLock(async () => {
    if (account(token()) !== user_id) throw new Error('Аккаунт изменился')
    if (!active && token() !== previous) return
    await authRequest('refresh', {user_id, active})
    if (active) localStorage.setItem(activityKey, String(Date.now()))
  }).finally(() => {
    pending = undefined
    activityPending = false
  })
  return pending
}

export function useSessionActivity() {
  useEffect(() => {
    let timer: number | undefined
    function renew() {
      const current = token()
      if (current && !expired) {
        void refreshSession(current, true).catch(() => {})
      }
    }
    function activity(event: Event) {
      if (!event.isTrusted || !authenticated() || expired || document.hidden) return
      // Only trusted input schedules a renewal. No periodic heartbeat runs while idle.
      const elapsed = Date.now() - Number(localStorage.getItem(activityKey))
      window.clearTimeout(timer)
      if (elapsed >= interval) renew()
      else timer = window.setTimeout(renew, Math.min(interval - elapsed, 60_000))
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== tokenKey) return
      if (account(event.newValue) !== account(event.oldValue)) location.reload()
      else if (event.newValue && expired) {
        showPrompt(false)
      }
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove']
    events.forEach(type => document.addEventListener(type, activity, {capture: true, passive: true}))
    window.addEventListener('storage', onStorage)
    return () => {
      window.clearTimeout(timer)
      events.forEach(type => document.removeEventListener(type, activity, true))
      window.removeEventListener('storage', onStorage)
    }
  }, [])
}
