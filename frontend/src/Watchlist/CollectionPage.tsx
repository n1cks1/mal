import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useCategories, useEntries } from '../shared/api'
import { Notice } from '../shared/UI'
import { EntryRow } from './EntryRow'
import css from './Watchlist.module.scss'

export function CollectionPage() {
  const {id} = useParams()
  const [expandedId, setExpandedId] = useState<number>()
  const categories = useCategories()
  const entries = useEntries()
  const group = categories.data?.find(item => item.status === null && item.id === Number(id))
  const members = entries.data?.filter(item => item.global_category_ids.includes(group?.id ?? 0))
  return <>
    <Link className={css.back} to="/?list=anime"><ArrowLeft size={18} />Мои списки</Link>
    <Notice error={categories.error ?? entries.error} />
    {categories.data && !group && <p>Подборка не найдена</p>}
    {group && <section className={css.collection}>
      <h1>{group.name}</h1>
      {members?.length === 0 && <p>Добавьте первое аниме в подборку</p>}
      {members?.map(entry => <EntryRow key={entry.id} entry={entry} groups={categories.data ?? []}
        collectionId={group.id} expanded={expandedId === entry.id}
        open={() => setExpandedId(current => current === entry.id ? undefined : entry.id)} />
       )}
    </section>}
  </>
}
