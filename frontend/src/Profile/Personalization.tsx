import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { ThemePreviews } from '../theme/ThemePreviews'
import css from './Profile.module.scss'

export function PersonalizationPage() {
  return <div className={css.page}>
    <Link className={css.settingsBack} to="/settings"><ArrowLeft size={18} />Назад в настройки</Link>
    <div className={css.heading}>
      <h1 id="personalization-title">Персонализация</h1>
    </div>
    <section aria-labelledby="personalization-title"><ThemePreviews /></section>
  </div>
}
