import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Folder, FolderPlus, ChevronRight } from 'lucide-react'
import { type Category, type Entry } from '../shared/api'
import { Sheet } from '../shared/UI'
import css from './Watchlist.module.scss'

type Props = {
  groups: Category[]
  entries: Entry[]
  manage: () => void
}

export function GlobalCategories({groups, entries, manage}: Props) {
  const [mobile, setMobile] = useState(false)
  const content = <>
    <button className={css.manage} onClick={() => {setMobile(false); manage()}}>
      <FolderPlus size={18} />Управление
    </button>
    {groups.map(item => <Link key={item.id} className={css.folder} to={'/collections/' + item.id}
      onClick={() => setMobile(false)}>
      <Folder size={18} /><span>{item.name}</span>
      <small>{entries.filter(entry => entry.global_category_ids.includes(item.id)).length}</small>
    </Link>)}
  </>
  return <>
    <aside className={css.sidebar}>
      <h2>Мои подборки</h2>
      {content}
    </aside>
    <button className={css.mobileCategories} onClick={() => setMobile(true)}>
      <Folder size={18} />Мои подборки<ChevronRight size={18} />
    </button>
    {mobile && <Sheet title="Мои подборки" close={() => setMobile(false)}>{content}</Sheet>}
  </>
}
