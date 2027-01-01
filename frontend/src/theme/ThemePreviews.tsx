import type { CSSProperties } from 'react'
import { Check, Clapperboard } from 'lucide-react'
import { themePresets } from './presets'
import css from './ThemePreviews.module.scss'

export function ThemePreviews() {
  return <div className={css.panel}>
    <p>Сейчас используется тема «Аниме». Остальные палитры появятся позже.</p>
    <ul className={css.grid} aria-label="Превью тем приложения">
      {themePresets.map(preset => <li key={preset.id}
        className={css.card} data-current={preset.available}
        style={{
          '--preview-accent': preset.accent,
          '--preview-fill': preset.fill,
          '--preview-tint': preset.tint,
          '--preview-bg': preset.background,
          '--preview-on-fill': preset.onFill,
        } as CSSProperties}>
        <div className={css.sample} aria-hidden="true">
          <div className={css.sampleHeader}>
            <span className={css.sampleLogo}><Clapperboard size={11} /></span>
            <b>MAL</b>
            <span className={css.sampleMenu} />
          </div>
          <div className={css.sampleCard}>
            <span className={css.sampleTitle}>Мой список</span>
            <span className={css.sampleTint} />
            <span className={css.sampleAction}>Готово</span>
          </div>
        </div>
        <div className={css.meta}>
          <strong>{preset.label}</strong>
          <span className={css.badge}>
            {preset.available ? <><Check size={13} aria-hidden="true" />Текущая</> : 'Скоро'}
          </span>
        </div>
        <small>{preset.description}</small>
      </li>)}
    </ul>
  </div>
}
