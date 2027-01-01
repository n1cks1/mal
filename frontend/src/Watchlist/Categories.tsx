import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { api, client, type Category, type Status } from '../shared/api'
import { Notice, Toast, useToast } from '../shared/UI'
import css from './Watchlist.module.scss'

export function Categories({status, groups}: {status: Status | null; groups: Category[]}) {
  const [editing, setEditing] = useState<Category>()
  const [deleting, setDeleting] = useState<Category>()
  const [name, setName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (editing) inputRef.current?.focus() }, [editing])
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
  const submit = <button className={deleting ? 'danger' : 'primary'} disabled={!deleting && !name.trim()}>
    {deleting ? 'Удалить' : editing ? 'Сохранить' : 'Создать'}
  </button>
  return <form className={css.categoryManager} onSubmit={event => {
    event.preventDefault()
    if (!save.isPending && (deleting || name.trim())) save.mutate()
  }}>
    <fieldset disabled={save.isPending}>
      {deleting ? <p>Удалить «{deleting.name}»? Аниме останутся в списке.</p> :
        <div className={editing ? undefined : css.categoryCreate}>
          <label>{editing ? 'Новое название' : status === null ? 'Новая подборка' : 'Новая категория'}
            <input ref={inputRef} required maxLength={64} value={name} onChange={event => setName(event.target.value)} />
          </label>
          {!editing && submit}
        </div>}
      {(editing || deleting) && <div className={css.categoryActions}>
        {submit}
        <button type="button" onClick={reset}>Отмена</button>
      </div>}
      {deleting && status === null && save.error
        ? <Toast error close={save.reset} />
        : <Notice error={save.error} />}
      {!editing && !deleting && groups.length > 0 && <ul className={css.categoryRows}>
        {groups.map(item => <li key={item.id}>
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
        </li>)}
      </ul>}
    </fieldset>
  </form>
}
