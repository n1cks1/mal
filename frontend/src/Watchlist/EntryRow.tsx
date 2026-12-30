import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { api, airingStatuses, client, statuses, type Category, type Entry } from '../shared/api'
import { Poster, Sheet, Toast, useToast } from '../shared/UI'
import { useDesktop } from '../Layout/useDesktop'
import { EntryForm } from './EntryForm'
import { entryLink } from './entryLink'
import css from './Watchlist.module.scss'

export function MobileEntryEditor({entry, close}: {entry: Entry; close: () => void}) {
  return <Sheet title={entry.anime.title} close={close}>
    <EntryForm entry={entry} close={close} />
  </Sheet>
}

const checkedAtFormat = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

function EntryInfo({entry, collectionId}: {entry: Entry; collectionId?: number}) {
  if (collectionId) return <small>{statuses[entry.status]}</small>

  const {anime, episodes_watched: watched} = entry
  const {airing_status: status, episodes_released: released, episodes_total: total, checked_at: checkedAt} = anime
  const airing = airingStatuses[status ?? '']
  const checked = status === 'ongoing' && checkedAt ? new Date(checkedAt) : null
  return <>
    <small className={css.episodes}>
      {airing && <span>{airing}</span>}
      <span>Вышло: {released ?? '—'}{total != null && ` из ${total}`}</span>
    </small>
    {entry.status !== 'planned' && <span className={css.watched}>
      <small>Просмотрено: {watched}</small>
      {total != null && total > 0 && <progress max={total} value={watched} aria-label="Прогресс просмотра" />}
    </span>}
    {entry.status === 'completed' && released != null && released > watched &&
      <small className={css.unwatched}>Непросмотренных серий: {released - watched}</small>}
    {entry.rewatch_number != null && entry.rewatch_number > 0 &&
      <small>Завершённых повторов: {entry.rewatch_number}</small>}
    {checked && !isNaN(checked.getTime()) && <small className={css.checked}>
      Проверено: <time dateTime={checked.toISOString()}>{checkedAtFormat.format(checked)}</time>
    </small>}
  </>
}

export function EntryRow({entry, groups, open, expanded, collectionId}: {
  entry: Entry; groups: Category[]; open: () => void; expanded: boolean; collectionId?: number
}) {
  const desktop = useDesktop()
  const {anime} = entry
  const card = anime.anime_url
    ? '/catalog/' + anime.anime_url
    : '/catalog?' + new URLSearchParams({q: anime.title, link: String(entry.id)})
  const from = collectionId ? '/collections/' + collectionId : '/?status=' + entry.status
  return <div className={css.entry} id={collectionId ? undefined : "entry-" + entry.id}>
    <div className="row">
      {desktop ? <div className={css.details}>
        <button aria-label={'Меню: ' + anime.title} aria-expanded={expanded} onClick={open} />
        <Poster url={anime.poster_url} />
        <div className={css.entryTitle}>
          <Link to={card} state={{from}}>{anime.title}</Link>
          <EntryInfo entry={entry} collectionId={collectionId} />
        </div>
      </div> : <button className={css.details} onClick={open}>
        <Poster url={anime.poster_url} />
        <span className={css.entryTitle}>
          <strong>{anime.title}</strong>
          <EntryInfo entry={entry} collectionId={collectionId} />
        </span>
      </button>}
      <button aria-label={(collectionId ? 'Меню: ' : 'Изменить: ') + anime.title} aria-expanded={desktop || collectionId ? expanded : undefined} onClick={open}><ChevronRight size={20} className={expanded ? css.expanded : undefined} /></button>
    </div>
    {expanded && collectionId && <CollectionSettings entry={entry} collectionId={collectionId}
      collectionName={groups.find(group => group.id === collectionId)?.name}
      close={open} card={card} from={from} />}
    {expanded && !collectionId && <div className={css.preview}>
        <EntryForm entry={entry} close={open} />
    </div>}
  </div>
}

function CollectionSettings({entry, collectionId, collectionName, close, card, from}: {
  entry: Entry; collectionId: number; collectionName?: string; close: () => void; card: string; from: string
}) {
  const desktop = useDesktop()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const remove = useMutation({
    mutationFn: () => api<Entry>('/watchlist/' + entry.id, 'PATCH', {remove_global_category_id: collectionId}),
    onSuccess: saved => {
      client.setQueryData<Entry[]>(['entries'], previous => previous?.map(item =>
        item.id === saved.id ? saved : item))
      toast('Аниме удалено из подборки')
      close()
    },
  })
  const actions = <div className={css.collectionSettings}>
    <Link to={entryLink(entry)}>Открыть в списке аниме</Link>
    <Link to={card} state={{from}}>Открыть карточку аниме</Link>
    <button className="danger" onClick={() => {
      remove.reset()
      setConfirming(true)
    }}>
      Удалить из этой подборки
    </button>
    {confirming && <Sheet title="Удалить из подборки?" busy={remove.isPending} close={() => setConfirming(false)}>
      <p>Удалить «{entry.anime.title}» из {collectionName ? 'подборки «' + collectionName + '»' : 'этой подборки'}?</p>
      {remove.error && <Toast error close={remove.reset} />}
      <button disabled={remove.isPending} onClick={() => setConfirming(false)}>Отмена</button>
      <button className="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
        Удалить из подборки
      </button>
    </Sheet>}
  </div>
  return desktop
    ? <div className={css.preview}>{actions}</div>
    : <Sheet title={entry.anime.title} close={close}>{actions}</Sheet>
}
