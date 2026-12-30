import { Link } from 'react-router-dom'
import { statuses, useEntries, type Status } from '../shared/api'
import { Notice } from '../shared/UI'
import css from './Profile.module.scss'

const keys = Object.keys(statuses) as Status[]

export function AnimeStats() {
  const entries = useEntries()
  const counts = {watching: 0, rewatching: 0, planned: 0, completed: 0, on_hold: 0, dropped: 0}
  let episodes = 0
  for (const entry of entries.data ?? []) {
    counts[entry.status]++
    episodes += entry.episodes_watched
  }

  return <div className={css.stats}>
    <h2>
      <Link to="/?list=anime" className={css.listLink}>Аниме</Link>
    </h2>
    <Notice error={entries.error} retry={() => entries.refetch()} />
    {entries.isPending && <p role="status">Загружаем статистику…</p>}
    {entries.data && <>
      <div className={css.totals}>
        <span>Всего в списке <strong>{entries.data.length}</strong></span>
        <span>Просмотрено серий <strong>{episodes.toLocaleString('ru-RU')}</strong></span>
      </div>
      {entries.data.length > 0 && <div className={css.bar} aria-hidden="true">
        {keys.map(key => counts[key] > 0 &&
          <span key={key} data-status={key} style={{flex: counts[key]}} />)}
      </div>}
      <div className={css.breakdown}>
        {keys.map(key => <Link key={key} to={'/?status=' + key} data-status={key}>
          <span>{statuses[key]}</span>
          <strong>{counts[key]}</strong>
        </Link>)}
      </div>
    </>}
  </div>
}
