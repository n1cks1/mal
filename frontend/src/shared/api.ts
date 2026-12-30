import { QueryClient, useQuery } from '@tanstack/react-query'
import {refreshSession, revokeSession, token} from './session'

export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
})

export {authenticated, login} from './session'

export async function logout() {
  await revokeSession()
  client.clear()
  location.replace('/login')
}

export function api<T = void>(path: string, method?: string, body?: unknown, signal?: AbortSignal): Promise<T>
export async function api(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<unknown> {
  const initialToken = token()
  const headers = new Headers()
  if (initialToken) headers.set('Authorization', 'Bearer ' + initialToken)
  if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const payload = body instanceof FormData ? body : JSON.stringify(body)
  async function send() {
    try {
      return await fetch('/api' + path, {
        method, headers, signal, body: payload,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new Error('Нет связи с сервером. Проверьте подключение.')
    }
  }
  let response = await send()
  if (response.status === 401 && initialToken && !path.startsWith('/auth/') && !signal?.aborted) {
    await refreshSession(initialToken)
    headers.set('Authorization', 'Bearer ' + token())
    response = await send()
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(typeof data?.detail === 'string' ? data.detail :
      response.status === 422 ? 'Проверьте введённые данные' : 'Ошибка сервера. Попробуйте ещё раз.')
  }
  return response.status === 204 ? undefined : response.json()
}

export const airingStatuses: Record<string, string> = {
  anons: 'анонс',
  ongoing: 'выходит',
  released: 'завершено'
}

export const statuses = {
  planned: 'Запланировано',
  watching: 'Смотрю',
  rewatching: 'Пересматриваю',
  completed: 'Просмотрено',
  on_hold: 'Отложено',
  dropped: 'Брошено',
}
export type Status = keyof typeof statuses
export type Anime = {
  checked_at?: string | null
  episodes_total: number | null; episodes_released: number | null; airing_status: string | null
  title: string; external_id: string; anime_url: string | null; poster_url: string | null
}
export type Details = Anime & {
  mal_score: number | null; myanimelist_id: number | null
  score: number | null; season: string | null
  year: number | null; genres: string[]; studios: string[]; description: string | null
}
export type Entry = {
  id: number; status: Status; episodes_watched: number; category_id: number | null
  rewatch_number: number | null
  global_category_ids: number[]
  anime: Anime & {source: string}
}
export type Category = {id: number; name: string; status: Status | null}
export type FavoriteList = 'anime' | null
export type Profile = {
  id: number; username: string; display_name: string; avatar_url: string | null
  favorite_list: FavoriteList
}

export const useEntries = () => useQuery({
  queryKey: ['entries'], queryFn: () => api<Entry[]>('/watchlist'),
})
export const useCategories = () => useQuery({
  queryKey: ['categories'], queryFn: () => api<Category[]>('/watchlist/categories'),
})
export const useProfile = () => useQuery({
  queryKey: ['profile'], queryFn: ({signal}) => api<Profile>('/users/me', 'GET', undefined, signal),
})

export function episodeInfo(anime: Anime) {
  return `Вышло: ${anime.episodes_released ?? '—'} · Всего: ${anime.episodes_total ?? '—'}`
}
