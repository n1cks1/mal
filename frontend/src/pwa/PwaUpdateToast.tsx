import { useEffect, useState } from 'react'
import { BadgeCheck, RefreshCw, X } from 'lucide-react'
import { usePwaUpdate } from './usePwaUpdate'
import css from './PwaUpdateToast.module.scss'

function releaseLabel(version?: string) {
  const clean = version?.trim().replace(/^v(?=\d)/i, '')
  return clean ? `v${clean}` : ''
}

export function PwaUpdateToast() {
  const {
    available, version, isUpdating, error, applyUpdate,
    updatedVersion, dismissUpdated, dismissAvailable,
  } = usePwaUpdate()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const updated = releaseLabel(updatedVersion)
  const upcoming = releaseLabel(version)
  const success = Boolean(updated && !error && !isUpdating)
  const message = isUpdating ? 'Обновляем MAL…'
    : error ? error
    : success ? `MAL обновлён до ${updated}`
    : available ? (upcoming ? `Доступна версия ${upcoming}` : 'Доступно обновление MAL')
    : ''

  // Never dismiss the actionable prompt on a timer or take focus away from an editor.
  useEffect(() => {
    if (!success || hovered || focused) return
    const timer = window.setTimeout(dismissUpdated, 10_000)
    return () => window.clearTimeout(timer)
  }, [success, updated, hovered, focused, dismissUpdated])

  return <div className={css.anchor}>
    <div className={message ? css.toast : css.idle}
      onPointerEnter={event => setHovered(event.pointerType === 'mouse')}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={event => setFocused(event.currentTarget.contains(event.relatedTarget))}>
      {message && (success
        ? <BadgeCheck className={css.icon} size={20} aria-hidden="true" />
        : <RefreshCw className={css.icon} size={18} aria-hidden="true" />)}
      <span className={css.message} role="status" aria-atomic="true">{message}</span>
      {message && !success && !isUpdating && <button type="button" className={css.action}
        onClick={applyUpdate}>{error ? 'Повторить' : 'Обновить'}</button>}
      {message && !isUpdating && <button type="button" className={css.close}
        aria-label="Закрыть уведомление" onClick={success ? dismissUpdated : dismissAvailable}>
        <X size={18} aria-hidden="true" />
      </button>}
    </div>
  </div>
}
