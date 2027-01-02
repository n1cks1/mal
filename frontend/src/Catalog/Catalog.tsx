import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronRight, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  api,
  client,
  airingStatuses, episodeInfo,
  statuses,
  useEntries,
  type Anime,
  type Details
} from '../shared/api'
import { useDesktop } from '../Layout/useDesktop'
import { Notice, Poster } from '../shared/UI'
import { EntryForm } from '../Watchlist/EntryForm'
import { entryLink } from '../Watchlist/entryLink'
import css from './Catalog.module.scss'

export function Catalog() {
  const [params] = useSearchParams()
  return (
    <section className={css.catalog}>
      <h1>{params.get('link') ? 'Привязать к Shikimori' : 'Каталог'}</h1>
      <CatalogSearch />
    </section>
  )
}

export function CatalogSearch({ inline = false, animeList = false }: { inline?: boolean; animeList?: boolean }) {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [input, setInput] = useState(query)
  const [open, setOpen] = useState(!inline || Boolean(query))
  const searchRoot = useRef<HTMLDivElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!inline || !open) return
    // A list can restore its results from the URL without focusing the input.
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !searchRoot.current?.contains(event.target)) setOpen(false)
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      // Keep native search-field clearing from erasing the inline query.
      if (event.target === searchInput.current) event.preventDefault()
      setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [inline, open])
  const legacy = params.get('link')
  const { pathname, hash } = useLocation()
  const returnParams = new URLSearchParams(params)
  returnParams.set('q', query)
  const returnTo = pathname + '?' + returnParams.toString() + hash
  useEffect(() => {
    if (input.trim() === query) return
    const timer = setTimeout(() => setQuery(input.trim()), input.trim() ? 250 : 0)
    return () => clearTimeout(timer)
  }, [input, query])
  useEffect(() => {
    if (inline || query === (params.get('q') || '')) return
    setParams(
      previous => {
        if (query) previous.set('q', query)
        else previous.delete('q')
        return previous
      },
      { replace: true }
    )
  }, [inline, query, params, setParams])
  const results = useQuery({
    queryKey: ['search', query, animeList],
    queryFn: ({ signal }) =>
      api<(Anime & { year: number | null })[]>(
        '/catalog/search?q=' + encodeURIComponent(query) + (animeList ? '&anime_list=true' : ''),
        'GET',
        undefined,
        signal
      ),
    enabled: open && Boolean(query.trim()) && query === input.trim()
  })
  return (
    <div
      ref={searchRoot}
      className={inline ? css.inline : undefined}
      onBlur={event => {
        if (inline && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <form
        className='row'
        onSubmit={event => {
          event.preventDefault()
          setOpen(true)
          setQuery(input.trim())
        }}
      >
        <label className='search'>
          <Search size={20} />
          <input
            ref={searchInput}
            type='search'
            maxLength={100}
            value={input}
            placeholder={inline ? 'Поиск по каталогу' : 'Название аниме'}
            aria-label={inline ? 'Поиск по каталогу' : 'Название аниме'}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={event => {
              setInput(event.target.value)
              setOpen(true)
            }}
          />
        </label>
        <button className='primary' disabled={!input.trim()}>
          Найти
        </button>
      </form>
      {open && query && query === input.trim() && (
        <div className={css.results}>
          <Notice error={results.error} retry={() => results.refetch()} />
          {results.isFetching && <p>Ищем аниме…</p>}
          {results.data?.length === 0 && <p>Ничего не найдено</p>}
          {results.data?.map(item => (
            <Link
              className={css.result}
              key={item.external_id}
              to={'/catalog/' + item.anime_url}
              state={{ returnTo, legacy, from: pathname }}
            >
              <Poster url={item.poster_url} />
              <div>
                <strong>{item.title}</strong>
                <small>
                  {item.year} · {episodeInfo(item)}
                </small>
              </div>
              <ChevronRight size={20} />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function Rating({name, icon, url, score}: {
  name: string; icon: string; url: string; score: number | null
}) {
  const value = score?.toFixed(2) ?? '—'
  return (
    <a className={css.rating} href={url} target="_blank" rel="noopener noreferrer"
      aria-label={name + ': ' + (score ? value : 'Нет оценки')} title={name}>
      <img src={icon} alt="" width="24" height="24" />
      <span>{name}</span>
      <strong>{value}</strong>
    </a>
  )
}

function Ratings({anime}: {anime: Details}) {
  const malId = anime.myanimelist_id
  const yummy = useQuery({
    queryKey: ['yummyanime-rating', malId],
    queryFn: ({signal}) => api<{score: number | null; url: string} | null>(
      '/catalog/ratings/yummyanime/' + malId, 'GET', undefined, signal
    ),
    enabled: !!malId,
    staleTime: 300_000
  })
  return (
    <div className={css.ratings}>
      <Rating name="Shikimori" icon="/shikimori.svg"
        url={'https://shikimori.io/animes/' + anime.external_id} score={anime.score} />
      {malId && <Rating name="MyAnimeList" icon="/mal.svg"
        url={'https://myanimelist.net/anime/' + malId} score={anime.mal_score} />}
      {yummy.data && <Rating name="YummyAnime" icon="/yummyanime.svg"
        url={yummy.data.url} score={yummy.data.score} />}
    </div>
  )
}

type RelatedWork = {
  id: number
  title: string
  relation: string
  relation_type: string
  airing_status: string | null
  poster_url: string | null
  year: number | null
}

function RelatedSection({title, works, loading}: {title: string; works: RelatedWork[]; loading: boolean}) {
  const [expanded, setExpanded] = useState(false)
  const {pathname} = useLocation()
  if (!loading && !works.length) return null
  return (
    <section className={css.related} aria-busy={loading}>
      <h2>{title}</h2>
      {loading && [0, 1].map(index => (
        <div className={css.relatedSkeleton} key={index} aria-hidden="true">
          <span />
          <div><span /><span /></div>
        </div>
      ))}
      {(expanded ? works : works.slice(0, 5)).map(work => (
        <Link className={css.result} key={work.id} to={'/catalog/' + work.id} state={{from: pathname}}>
          <Poster url={work.poster_url} />
          <div>
            <strong>{work.title}</strong>
            <small>
              {[work.relation, work.year, airingStatuses[work.airing_status ?? '']].filter(Boolean).join(' · ')}
            </small>
          </div>
          <ChevronRight size={18} />
        </Link>
      ))}
      {works.length > 5 && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Свернуть' : 'Показать все (' + works.length + ')'}
      </button>}
    </section>
  )
}

function RelatedWorks({id}: {id: string}) {
  const related = useQuery({
    queryKey: ['anime-related', id],
    queryFn: ({signal}) => api<RelatedWork[]>('/catalog/anime/' + id + '/related', 'GET', undefined, signal),
    staleTime: 300_000,
  })
  const works = related.data ?? []
  const storyline = ['Prequel', 'Parent Story', 'Sequel']
  const inStoryline = (work: RelatedWork) => storyline.includes(work.relation_type)
  return <>
    <Notice error={related.error} retry={() => related.refetch()} />
    <RelatedSection loading={related.isPending} title="Сюжетная линия" works={works.filter(inStoryline)} />
    <RelatedSection loading={related.isPending} title="Связанные аниме" works={works.filter(work => !inStoryline(work))} />
  </>
}

function AnimePoster({url, title}: {url: string | null; title: string}) {
  const desktop = useDesktop()
  const preview = useRef<HTMLDialogElement>(null)
  if (desktop || !url) return <Poster url={url} />

  return (
    <div>
      <button className={css.posterButton} aria-label="Увеличить постер" aria-haspopup="dialog"
        onClick={() => preview.current?.showModal()}>
        <Poster url={url} />
      </button>
      <dialog ref={preview} className={css.posterPreview} aria-label={title} onClick={() => preview.current?.close()}>
        <button aria-label="Закрыть постер">
          <img src={url} alt={title} />
        </button>
      </dialog>
    </div>
  )
}

export function AnimePage() {
  const { state } = useLocation()
  const { slug } = useParams()
  const entries = useEntries()
  const result = useQuery({
    queryKey: ['anime', slug],
    queryFn: () => api<Details>('/catalog/anime/' + encodeURIComponent(slug!))
  })
  const anime = result.data
  const authors = useQuery({
    queryKey: ['anime-authors', slug],
    queryFn: ({signal}) => api<string[]>('/catalog/anime/' + encodeURIComponent(slug!) + '/authors', 'GET', undefined, signal),
    enabled: !!anime,
    staleTime: 300_000,
  })
  const existing = entries.data?.find(
    entry => entry.anime.source === 'shikimori' && entry.anime.external_id === anime?.external_id
  )
  const legacy = entries.data?.find(
    entry => entry.id === Number(state?.legacy) && entry.anime.source !== 'shikimori'
  )
  const navigate = useNavigate()
  const collectionId = Number(state?.from?.match(/^[/]collections[/]([0-9]+)$/)?.[1]) || null
  const assign = useMutation({
    mutationFn: () =>
      api('/watchlist/' + existing!.id, 'PATCH', { add_global_category_id: collectionId }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['entries'] })
      navigate(state.from)
    }
  })
  const link = useMutation({
    mutationFn: () => api('/watchlist/' + legacy!.id + '/anime/' + slug, 'PUT'),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['entries'] })
      navigate('/?status=' + legacy!.status)
    }
  })
  const from = state?.from ?? '/catalog'
  const back = state?.returnTo ?? (state?.query
    ? from + '?q=' + encodeURIComponent(state.query) + (state.legacy ? '&link=' + state.legacy : '')
    : from)
  return (
    <>
      <Link className={css.back} to={back}>
        <ArrowLeft size={18} />
        {from === '/' ? 'Мои списки' : from === '/catalog' ? 'Каталог' : 'Назад'}
      </Link>
      <Notice error={result.error} retry={() => result.refetch()} />
      {result.isPending && <p>Загружаем карточку…</p>}
      {anime && (
        <div className={css.detail}>
          <section>
            <div className={css.info}>
              <AnimePoster key={anime.external_id} url={anime.poster_url} title={anime.title} />
              <div>
                <h1>{anime.title}</h1>
                <Ratings anime={anime} />
              </div>
              <dl className={css.metadata}>
                <div><dt>Жанры:</dt><dd>{anime.genres.join(' ') || '—'}</dd></div>
                {!!authors.data?.length && (
                  <div>
                    <dt>{authors.data.length === 1 ? 'Автор оригинала:' : 'Авторы оригинала:'}</dt>
                    <dd>{authors.data.join(', ')}</dd>
                  </div>
                )}
                {!!anime.studios?.length && (
                  <div>
                    <dt>{anime.studios.length === 1 ? 'Студия:' : 'Студии:'}</dt>
                    <dd>{anime.studios.join(', ')}</dd>
                  </div>
                )}
                <div>
                  <dt>Статус:</dt>
                  <dd>{airingStatuses[anime.airing_status ?? ''] ?? 'Неизвестно'}</dd>
                </div>
                <div>
                  <dt>Время выхода:</dt>
                  <dd>{anime.year ? [anime.season, anime.year].filter(Boolean).join(' ') : 'Неизвестно'}</dd>
                </div>
                <div><dt>Вышло серий:</dt><dd>{anime.episodes_released ?? '—'}</dd></div>
                <div><dt>Всего серий:</dt><dd>{anime.episodes_total ?? '—'}</dd></div>
              </dl>
            </div>
            {anime.description && <p>{anime.description}</p>}
          </section>
          <section className={css.listPanel}>
            <Notice error={entries.error} retry={() => entries.refetch()} />
            <Notice error={link.error} />
            <Notice error={assign.error} />
            {legacy && !existing ? (
              <button className='primary' disabled={link.isPending} onClick={() => link.mutate()}>
                Привязать «{legacy.anime.title}»
              </button>
            ) : existing && collectionId && !existing.global_category_ids.includes(collectionId) ? (
              <button
                className='primary'
                disabled={assign.isPending}
                onClick={() => assign.mutate()}
              >
                Добавить в подборку
              </button>
            ) : existing ? (
              <>
                <small className={css.listHint}>Нажмите сюда, чтобы перейти к аниме в вашем списке</small>
                <Link className='primary' to={entryLink(existing)}>
                  В списке · {statuses[existing.status]}
                </Link>
              </>
            ) : (
              entries.data && <EntryForm anime={anime} collectionId={collectionId} />
            )}
          </section>
          <RelatedWorks key={anime.external_id} id={anime.external_id} />
        </div>
      )}
    </>
  )
}
