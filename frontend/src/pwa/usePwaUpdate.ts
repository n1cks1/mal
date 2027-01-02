import { useCallback, useEffect, useRef, useState } from 'react'
import { observeUpdate, recordRelease, type UpdateState } from './observeUpdate'
import { observeHttpUpdate } from './observeHttpUpdate'

declare const __MAL_RELEASE_VERSION__: string

export function usePwaUpdate() {
  const [state, setState] = useState<UpdateState>({ available: false, isUpdating: false })
  const observer = useRef<ReturnType<typeof observeUpdate> | ReturnType<typeof observeHttpUpdate> | null>(null)
  useEffect(() => {
    if (!import.meta.env.PROD) return
    const notify = (patch: Partial<UpdateState>) => setState(prev => ({ ...prev, ...patch }))
    for (const storage of ['localStorage', 'sessionStorage'] as const) {
      try {
        const updatedVersion = recordRelease(window[storage], __MAL_RELEASE_VERSION__)
        if (updatedVersion) notify({ updatedVersion })
        break
      } catch { /* Restricted storage: try the tab-local store, otherwise no success toast. */ }
    }
    const fallback = () => {
      observer.current?.dispose()
      const currentBuild = document.querySelector<HTMLMetaElement>('meta[name="mal-build"]')?.content
      if (currentBuild) observer.current = observeHttpUpdate(currentBuild, window, document, notify)
    }
    try {
      if (window.isSecureContext && 'serviceWorker' in navigator && navigator.serviceWorker) {
        observer.current = observeUpdate(navigator.serviceWorker, window, document, notify, fallback)
      } else fallback()
    } catch { fallback() } // The serviceWorker getter may itself throw under restricted storage.
    return () => { observer.current?.dispose(); observer.current = null }
  }, [])
  const applyUpdate = useCallback(() => observer.current?.applyUpdate(), [])
  const dismissAvailable = useCallback(() => observer.current?.dismissAvailable(), [])
  const dismissUpdated = useCallback(() => setState(prev => ({ ...prev, updatedVersion: undefined })), [])
  return { ...state, applyUpdate, dismissAvailable, dismissUpdated }
}
