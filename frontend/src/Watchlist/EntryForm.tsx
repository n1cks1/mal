import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { api, client, episodeInfo, statuses, useCategories, type Details, type Entry, type Status } from '../shared/api'
import css from './Watchlist.module.scss'
import { useDesktop } from '../Layout/useDesktop'
import { CollectionChoices, useSaveCollections } from './CollectionChoices'
import { Notice, Sheet, Toast, useToast } from '../shared/UI'

type Props = {entry: Entry; close: () => void} | {anime: Details; collectionId?: number | null}

function sameCollections(ids: number[], original: number[]) {
  return ids.length === original.length && ids.every(id => original.includes(id))
}

export function EntryForm(props: Props) {
  const entry = 'entry' in props ? props.entry : undefined
  const anime = 'anime' in props ? props.anime : props.entry.anime
  const [status, setStatus] = useState<Status>(entry?.status ?? 'planned')
  const [draftCount, setDraftCount] = useState<number | ''>()
  const [rewatchCount, setRewatchCount] = useState<number | ''>()
  const startingRewatch = status === 'rewatching' && entry?.status !== 'rewatching'
  const suggestRewatch = entry?.status === 'completed' && status === 'watching'
  const resetting = !!entry && entry.status !== 'planned' && status === 'planned'
  const completing = entry?.status !== 'completed' && status === 'completed'
  const ongoing = anime.airing_status === 'ongoing'
  const released = anime.airing_status === 'released'
  const fixedCount = resetting ? 0 : completing && released ? anime.episodes_total : null
  const confirmCompletion = completing && (!released || anime.episodes_total == null)
  const previousCount = entry?.episodes_watched ?? 0
  const count = startingRewatch ? rewatchCount ?? 0 : fixedCount ?? draftCount ?? previousCount
  let effectiveStatus = status
  if (count !== '' && !completing) {
    if (status === 'completed' && count < previousCount) effectiveStatus = 'watching'
    if ((status === 'planned' || status === 'watching') && count > previousCount) {
      effectiveStatus = released && count === anime.episodes_total ? 'completed' : 'watching'
    }
  }
  const [groups, setGroups] = useState<Partial<Record<Status, number>>>({})
  const group = groups[effectiveStatus] ?? (entry?.status === effectiveStatus ? entry.category_id : null) ?? 0
  const [confirmation, setConfirmation] = useState<ReturnType<typeof changes>>()
  const [selected, setSelected] = useState(entry?.global_category_ids ??
    ('collectionId' in props && props.collectionId ? [props.collectionId] : []))
  const desktop = useDesktop()
  const modal = desktop && !!entry
  const [draft, setDraft] = useState<number[]>()
  const [remove, setRemove] = useState(false)
  const categories = useCategories()
  const toast = useToast()
  const navigate = useNavigate()
  const saveCollections = useSaveCollections(entry?.id, saved => {
    toast('Подборки сохранены')
    setSelected(saved.global_category_ids)
    setDraft(undefined)
  })
  function changes(data: FormData) {
    const count = Number(data.get('count'))
    return {
      status: effectiveStatus, category_id: group || null,
      ...(effectiveStatus === 'rewatching' && {rewatch_number: Number(data.get('rewatch_number'))}),
      ...(!modal && {global_category_ids: selected}),
      ...(entry?.episodes_watched !== count || startingRewatch ? {episodes_watched: count} : {}),
    }
  }

  const save = useMutation({
    mutationFn: async (body: ReturnType<typeof changes>) => {
      if (remove) {
        await api('/watchlist/' + entry!.id, 'DELETE')
        return
      }
      return entry ? api<Entry>('/watchlist/' + entry.id, 'PATCH', body)
        : api<Entry>('/watchlist', 'POST', {...body, anime_url: anime.anime_url})
    },
    onSuccess: async saved => {
      if (saved && entry) {
        client.setQueryData<Entry[]>(['entries'], previous => previous?.map(item =>
          item.id === saved.id ? saved : item))
      }
      await client.invalidateQueries({queryKey: ['entries']})
      toast(remove ? 'Аниме удалено из списка' : entry ? 'Изменения сохранены' : 'Аниме добавлено в список')
      if ('close' in props) props.close()
      if (saved && 'collectionId' in props && props.collectionId && selected.includes(props.collectionId)) {
        navigate('/collections/' + props.collectionId)
      } else if (saved && entry?.status !== saved.status) {
        navigate('/?status=' + saved.status)
      }
    },
  })
  return <>
    <form onSubmit={event => {
      event.preventDefault()
      const body = changes(new FormData(event.currentTarget))
      if ('entry' in props && !remove &&
        body.status === props.entry.status &&
        body.category_id === props.entry.category_id &&
        body.episodes_watched === undefined &&
        (body.rewatch_number === undefined || body.rewatch_number === props.entry.rewatch_number) &&
        (modal || sameCollections(selected, props.entry.global_category_ids))) {
        props.close()
        return
      }
      if (!remove && confirmCompletion) setConfirmation(body)
      else save.mutate(body)
    }}>
      {remove ? <>
        <p>Удалить аниме из списка вместе с прогрессом?</p>
        <button className="danger" disabled={save.isPending}>Удалить</button>
        <button type="button" onClick={() => setRemove(false)}>Отмена</button>
      </> : <>
        <label>Статус<select value={effectiveStatus} onChange={event => {
          setStatus(event.target.value as Status)
        }}>
          {Object.entries(statuses).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
          {suggestRewatch && <small className={css.completionWarning} role="status">
            Смотрите заново? Выберите «Пересматриваю». В «Смотрю» прогресс сохранится.
          </small>}
          {resetting && entry.episodes_watched > 0 && <small className={css.completionWarning} role="status">
            При сохранении прогресс сбросится с {entry.episodes_watched} до 0 серий.
          </small>}
          {effectiveStatus !== status && <small className={css.completionWarning} role="status">
            При сохранении статус изменится на «{statuses[effectiveStatus]}».
          </small>}
          {entry?.status === 'rewatching' && completing && <small className={css.completionWarning}>
            Завершённых повторов станет {(entry.rewatch_number ?? 0) + 1}.
          </small>}
        </label>
        <label>Категория в «{statuses[effectiveStatus]}»<select value={group} onChange={event => {
          setGroups(current => ({...current, [effectiveStatus]: Number(event.target.value)}))
        }}>
          <option value={0}>Без категории</option>
          {categories.data?.filter(item => item.status === effectiveStatus).map(item =>
            <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></label>
        {!modal && <details className={css.collections}>
          <summary>Подборки · {selected.length}</summary>
          <CollectionChoices ids={selected} change={setSelected} />
        </details>}
        <Notice error={categories.error} retry={() => categories.refetch()} />
        {!entry && <small>{episodeInfo(anime)}</small>}
        {entry && !desktop && <span role="status">
          <strong>{episodeInfo(anime)}</strong>
        </span>}
        <label>Просмотрено эпизодов<input name="count" type="number" inputMode="numeric"
          min={0} max={fixedCount ?? (entry && ongoing ? 2147483647 : Math.max(
            anime.episodes_released ?? anime.episodes_total ?? 2147483647, entry?.episodes_watched ?? 0
          ))}
          value={count} readOnly={fixedCount !== null}
          onChange={event => {
            const value = event.target.value === '' ? '' : Number(event.target.value)
            if (startingRewatch) setRewatchCount(value)
            else setDraftCount(value)
          }} required /></label>
        {effectiveStatus === 'rewatching' && <label>Завершённых повторов
          <input name="rewatch_number" type="number" inputMode="numeric" min={0} max={2147483647}
            defaultValue={entry?.rewatch_number ?? 0} required />
        </label>}
        {modal && <button type="button" className={css.collectionButton}
          disabled={save.isPending || !categories.data} onClick={() => {
            saveCollections.reset()
            setDraft(selected)
          }}>Подборки · {selected.length}</button>}
        <button className="primary" disabled={save.isPending || !categories.data}>
          {entry ? 'Сохранить' : 'Добавить в список'}
        </button>
        {entry && entry.anime.source !== 'shikimori' &&
          <Link to={'/catalog?link=' + entry.id + '&q=' + encodeURIComponent(anime.title)}>Привязать к Shikimori</Link>}
        {entry?.anime.source === 'shikimori' && anime.anime_url && <Link to={'/catalog/' + anime.anime_url}>Открыть карточку аниме</Link>}
        {entry && <button className="danger" type="button" onClick={() => setRemove(true)}>Удалить из списка</button>}
      </>}
      {save.error && <Toast error close={save.reset} />}
    </form>
    {confirmation && <Sheet title="Отметить как просмотренное?" close={() => setConfirmation(undefined)}>
      <p>{ongoing ? 'Аниме ещё выходит.' : 'Общее число серий неизвестно.'} Просмотрено серий: {count}.</p>
      <button className="primary" onClick={() => {
        setConfirmation(undefined)
        save.mutate(confirmation)
      }}>Отметить как просмотренное</button>
    </Sheet>}
    {modal && draft && <Sheet title="Подборки" close={() => setDraft(undefined)} busy={saveCollections.isPending}>
      <strong>{anime.title}</strong>
      <CollectionChoices ids={draft} change={setDraft} />
      {saveCollections.error && <Toast error close={saveCollections.reset} />}
      <button className="primary" disabled={saveCollections.isPending || !categories.data}
        onClick={() => {
          if (sameCollections(draft, selected)) setDraft(undefined)
          else saveCollections.mutate(draft)
        }}>Сохранить подборки</button>
    </Sheet>}
  </>
}
