import { useCallback, useEffect, useRef, useState } from 'react'
import { observeUpdate, recordRelease, type UpdateState } from './observeUpdate'

declare const __MAL_RELEASE_VERSION__: string

export function usePwaUpdate() {
  const [state, setState] = useState<UpdateState>({ available: false, isUpdating: false })
  const observer = useRef<ReturnType<typeof observeUpdate> | null>(null)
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
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return
    observer.current = observeUpdate(navigator.serviceWorker, window, document, notify)
    return () => { observer.current?.dispose(); observer.current = null }
  }, [])
  const applyUpdate = useCallback(() => observer.current?.applyUpdate(), [])
  const dismissAvailable = useCallback(() => observer.current?.dismissAvailable(), [])
  const dismissUpdated = useCallback(() => setState(prev => ({ ...prev, updatedVersion: undefined })), [])
  return { ...state, applyUpdate, dismissAvailable, dismissUpdated }
}
