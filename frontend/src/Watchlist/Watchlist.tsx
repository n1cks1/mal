import { useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Bookmark, CheckCheck, ChevronRight, CirclePause, CircleX, FolderPlus, Repeat, Play } from 'lucide-react'
import { api, client, statuses, useCategories, useEntries, type Entry, type Status } from '../shared/api'
import { Notice, Sheet } from '../shared/UI'
import { useDesktop } from '../Layout/useDesktop'
import { EntryRow, MobileEntryEditor } from './EntryRow'
import { GlobalCategories } from './GlobalCategories'
import { Categories } from './Categories'
import css from './Watchlist.module.scss'

const icons = {watching: Play, rewatching: Repeat, planned: Bookmark, completed: CheckCheck, on_hold: CirclePause, dropped: CircleX}
const tabs = Object.keys(statuses) as Status[]

// Only the initial history entry represents a browser reload.
const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
const reloadKey = navigation?.type === 'reload' ? window.history.state?.key ?? 'default' : null

export function Watchlist() {
  const desktop = useDesktop()
  const entries = useEntries()
  const categories = useCategories()
  const [params] = useSearchParams()
  const {key: locationKey, hash} = useLocation()
  const [opened, setOpened] = useState<Partial<Record<Status, boolean>>>({})
  const [priority, setPriority] = useState<Status>('watching')
  const [expandedId, setExpandedId] = useState<number>()
  const [editing, setEditing] = useState<Entry>()
  const [manager, setManager] = useState<Status | null>()
  const [local, setLocal] = useState<Partial<Record<Status, number>>>({})
  const global = categories.data?.filter(item => item.status === null) ?? []
  const status = params.get('status')
  const targetId = Number(hash.match(/^#entry-([0-9]+)$/)?.[1])
  const [pendingTarget, setPendingTarget] = useState(false)
  useLayoutEffect(() => {
    if (locationKey === reloadKey || !status || !entries.isSuccess || !Object.hasOwn(statuses, status)) return
    setPriority(status as Status)
    setPendingTarget(true)
    setOpened(current => ({...current, [status]: true}))
    if (targetId) {
      setLocal(current => ({...current, [status]: undefined}))
      setExpandedId(targetId)
    }
  }, [status, entries.isSuccess, locationKey, targetId])
  useLayoutEffect(() => {
    if (!pendingTarget || !status || categories.isPending) return
    setPendingTarget(false)
    const row = targetId && document.getElementById('entry-' + targetId)
    if (row) {
      const category = row.closest('details')
      if (category) category.open = true
      row.scrollIntoView({block: 'center'})
    } else {
      document.getElementById(status)?.scrollIntoView({block: 'start'})
    }
  }, [pendingTarget, status, targetId, categories.isPending])
  useEffect(() => {
    if (!entries.isSuccess) return
    const controller = new AbortController()
    const {signal} = controller
    let timer: ReturnType<typeof setTimeout>
    let remaining = 0
    async function sync(start: boolean) {
      const pending = await api<number>(start ? '/watchlist/sync?status=' + priority : '/watchlist/sync',
        start ? 'POST' : 'GET', undefined, signal)
      if (signal.aborted) return
      if (!pending || pending < remaining) {
        await client.invalidateQueries({queryKey: ['entries']})
      }
      remaining = pending
      if (pending && !signal.aborted) {
        timer = setTimeout(() => void sync(false).catch(() => {}), 2000)
      }
    }
    void sync(true).catch(() => {})
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [entries.isSuccess, priority])
  const renderRow = (entry: Entry) => <EntryRow key={entry.id} entry={entry} groups={categories.data ?? []}
          expanded={desktop && expandedId === entry.id}
          open={() => desktop
            ? setExpandedId(current => current === entry.id ? undefined : entry.id)
            : setEditing(entry)} />
  const episodeCount = entries.data?.reduce((sum, item) => sum + item.episodes_watched, 0)
  return <>
    <div className={css.columns}>
      <section className={css.hero}>
        <h1>Аниме</h1>
        {entries.data && <div className={css.stats}>
          <div><strong>{entries.data.filter(entry => entry.status === 'watching').length}</strong>Смотрю</div>
          <div><strong>{entries.data.filter(entry => entry.status === 'completed').length}</strong>Просмотрено</div>
          <div><strong>{episodeCount}</strong>Серий</div>
        </div>}
      </section>
      <GlobalCategories groups={global} entries={entries.data ?? []} manage={() => setManager(null)} />
      <div className={css.sections}>
        <Notice error={categories.error} retry={() => categories.refetch()} />
        <Notice error={entries.error} retry={() => entries.refetch()} />
        {entries.isPending && <p>Загружаем список…</p>}
    {entries.data && tabs.map(key => {
      const Icon = icons[key]
      const groups = categories.data?.filter(item => item.status === key) ?? []
      const selectedGroup = groups.find(item => item.id === local[key])
      const items = entries.data!.filter(item => item.status === key)
      const rows = selectedGroup ? items.filter(item => item.category_id === selectedGroup.id) : items
      const folded = !opened[key]
      return <section className={css.list} id={key} key={key}>
        <div className={`row ${css.statusHeader}`}>
          <h2><button className={css.statusToggle} aria-expanded={!folded} onClick={() => {
            if (folded) setPriority(key)
            setOpened(current => ({...current, [key]: folded}))
            if (!folded && items.some(item => item.id === expandedId)) setExpandedId(undefined)
          }}>
            <Icon size={20} />{statuses[key]} <small>{items.length}</small>
            <ChevronRight className={css.statusArrow} size={18} />
          </button></h2>
          {!folded && <button aria-label={'Категории: ' + statuses[key]} disabled={!categories.data}
            onClick={() => setManager(key)}><FolderPlus size={19} />Категории</button>}
        </div>
        {!folded && <>
          {groups.length > 0 && <div className={css.groups}>
            <button aria-pressed={!selectedGroup} onClick={() => setLocal({...local, [key]: undefined})}>Все</button>
            {groups.map(group => <button key={group.id} aria-pressed={selectedGroup?.id === group.id}
              onClick={() => setLocal({...local, [key]: group.id})}>{group.name}</button>)}
          </div>}
          {rows.length === 0 && (selectedGroup || !groups.length) && <p>Здесь пока пусто</p>}
          {!selectedGroup ? <>
            {groups.map(group => {
              const members = rows.filter(entry => entry.category_id === group.id)
              return <details className={css.categoryGroup} key={group.id} onToggle={event => {
                if (!event.currentTarget.open && members.some(entry => entry.id === expandedId)) {
                  setExpandedId(undefined)
                }
              }}>
                <summary><ChevronRight size={17} /><span>{group.name}</span><small>{members.length}</small></summary>
                {members.length ? members.map(renderRow) : <p>Здесь пока пусто</p>}
              </details>
            })}
            {rows.filter(entry => !groups.some(group => group.id === entry.category_id)).map(renderRow)}
          </> : rows.map(renderRow)}
        </>}
      </section>
    })}
      </div>
    </div>
    {!desktop && editing && <MobileEntryEditor key={editing.id} entry={entries.data?.find(item => item.id === editing.id) ?? editing} close={() => setEditing(undefined)} />}
    {manager !== undefined && <Sheet title={manager ? 'Категории · ' + statuses[manager] : 'Мои подборки'}
      close={() => setManager(undefined)}>
      <Categories status={manager} groups={categories.data?.filter(item => item.status === manager) ?? []} />
    </Sheet>}
  </>
}
