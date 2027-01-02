import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import css from './Watchlist.module.scss'

type ListHeroProps = {
  title: string
  stats?: ReadonlyArray<{label: string; value: number}>
}

export function ListHero({title, stats}: ListHeroProps) {
  return <section className={css.hero}>
    <h1>{title}</h1>
    {stats && <div className={css.stats}>
      {stats.map(({label, value}) => <div key={label}><strong>{value}</strong>{label}</div>)}
    </div>}
  </section>
}

type StatusSectionProps = {
  id: string
  label: string
  icon: ReactNode
  count: number
  expanded: boolean
  onToggle: () => void
  action?: ReactNode
  children: () => ReactNode
}

export function StatusSection({id, label, icon, count, expanded, onToggle, action, children}: StatusSectionProps) {
  return <section className={css.list} id={id}>
    <div className={`row ${css.statusHeader}`}>
      <h2><button className={css.statusToggle} aria-expanded={expanded} onClick={onToggle}>
        {icon}{label} <small>{count}</small>
        <ChevronRight className={css.statusArrow} size={18} />
      </button></h2>
      {expanded && action}
    </div>
    {expanded && children()}
  </section>
}
