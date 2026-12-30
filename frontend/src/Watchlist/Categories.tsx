import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { api, client, type Category, type Status } from '../shared/api'
import { Notice, Toast, useToast } from '../shared/UI'

export function Categories({status, groups}: {status: Status | null; groups: Category[]}) {
  const [editing, setEditing] = useState<Category>()
  const [deleting, setDeleting] = useState<Category>()
  const [name, setName] = useState('')
  const toast = useToast()
  const save = useMutation({
    mutationFn: async () => {
      if (deleting) return api('/watchlist/categories/' + deleting.id, 'DELETE')
      if (editing) return api('/watchlist/categories/' + editing.id, 'PATCH', {name})
      return api('/watchlist/categories', 'POST', {status, name})
    },
    onSuccess: async () => {
      await client.invalidateQueries({queryKey: ['categories']})
      if (deleting) await client.invalidateQueries({queryKey: ['entries']})
      if (deleting && status === null) toast('Подборка удалена')
      reset()
    },
  })
  function reset() {
    setEditing(undefined)
    setDeleting(undefined)
    setName('')
    save.reset()
  }
  return <form onSubmit={event => {event.preventDefault(); save.mutate()}}>
    {deleting ? <>
      <p>Удалить «{deleting.name}»? Аниме останутся в списке.</p>
      <button className="danger" disabled={save.isPending}>Удалить</button>
    </> : <>
      <label>{editing ? 'Новое название' : 'Новая категория'}
        <input required maxLength={64} value={name} onChange={event => setName(event.target.value)} />
      </label>
      <button className="primary" disabled={!name.trim() || save.isPending}>{editing ? 'Сохранить' : 'Создать'}</button>
    </>}
    {deleting && status === null && save.error
      ? <Toast error close={save.reset} />
      : <Notice error={save.error} />}
    {(deleting || editing) && <button type="button" onClick={reset}>Отмена</button>}
    {!editing && !deleting && groups.map(item => <div key={item.id} className="row">
      <span>{item.name}</span>
      <button type="button" aria-label={'Переименовать ' + item.name} onClick={() => {
        setEditing(item)
        setName(item.name)
        save.reset()
      }}><Pencil size={18} /></button>
      <button type="button" aria-label={'Удалить ' + item.name} onClick={() => {
        setDeleting(item)
        save.reset()
      }}><Trash2 size={18} /></button>
    </div>)}
  </form>
}
