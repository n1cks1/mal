import { useMutation } from '@tanstack/react-query'
import { api, client, useCategories, type Entry } from '../shared/api'
import css from './Watchlist.module.scss'

export function useSaveCollections(id: number | undefined, onSaved: (entry: Entry) => void) {
  return useMutation({
    mutationFn: (ids: number[]) => api<Entry>('/watchlist/' + id, 'PATCH', {global_category_ids: ids}),
    onSuccess: saved => {
      client.setQueryData<Entry[]>(['entries'], previous => previous?.map(item =>
        item.id === saved.id ? saved : item))
      onSaved(saved)
    },
  })
}

export function CollectionChoices({ids, change}: {ids: number[]; change: (ids: number[]) => void}) {
  const categories = useCategories()
  const collections = categories.data?.filter(item => item.status === null) ?? []
  return <div className={css.collections}>
    {collections.length === 0 && <small>Нет подборок</small>}
    {collections.map(item => <label key={item.id}>
      <input type="checkbox" checked={ids.includes(item.id)} onChange={event => {
        change(event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id))
      }} />
      {item.name}
    </label>)}
  </div>
}
