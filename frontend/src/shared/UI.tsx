import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Clapperboard, ImageOff, X } from 'lucide-react'
import type { Profile } from './api'
import css from './UI.module.scss'

export function Brand() {
  return <span className={css.brand}><Clapperboard size={23} /> MAL</span>
}

export function Avatar({profile}: {profile?: Profile}) {
  return <span className={css.avatar}>{profile?.avatar_url
    ? <img src={profile.avatar_url} alt="" />
    : profile?.display_name[0]?.toUpperCase() || 'M'}</span>
}

export function Poster({url}: {url: string | null}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return <span className={css.poster}>{url && url !== failedUrl
    ? <img src={url} loading="lazy" alt="" onError={() => setFailedUrl(url)} />
    : <ImageOff />}</span>
}

export function Notice({error, retry}: {error: Error | null; retry?: () => void}) {
  return error && <div role="alert">{error.message} {retry && <button onClick={retry}>Повторить</button>}</div>
}

const ToastContext = createContext<(text: string) => void>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({children}: {children: ReactNode}) {
  const [message, setMessage] = useState<{text: string; id: number}>()
  function show(text: string) {
    setMessage(previous => ({text, id: (previous?.id ?? 0) + 1}))
  }
  return <ToastContext.Provider value={show}>
    {children}
    {message && <Toast key={message.id} text={message.text} close={() => setMessage(undefined)} />}
  </ToastContext.Provider>
}

export function Toast({text, close, error = false}: {text?: string; close: () => void; error?: boolean}) {
  const dismiss = useRef(close)
  const startY = useRef<number | null>(null)
  const [offset, setOffset] = useState(0)
  dismiss.current = close
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss.current(), 5000)
    return () => window.clearTimeout(timer)
  }, [text, error])
  function resetSwipe() {
    startY.current = null
    setOffset(0)
  }

  return <div className={css.toast} role={error ? 'alert' : 'status'}
    style={{translate: '0 ' + offset + 'px'}}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return
      startY.current = event.clientY
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      if (event.isPrimary && startY.current !== null) {
        setOffset(Math.min(0, event.clientY - startY.current))
      }
    }}
    onPointerUp={event => {
      if (!event.isPrimary || startY.current === null) return
      if (startY.current - event.clientY >= 24) close()
      else resetSwipe()
    }}
    onLostPointerCapture={resetSwipe}>
    {error ? <CircleAlert size={18} aria-hidden="true" /> : <CircleCheck size={18} aria-hidden="true" />}
    <span>{text ?? 'Попробуйте ещё раз'}</span>
  </div>
}

export function Sheet({title, close, children, busy = false}: {busy?: boolean; title: string; close: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={event => { if (busy) event.preventDefault(); else close() }} onClick={event => {
    if (!busy && event.target === ref.current) close()
  }}>
    <div className={css.sheet}>
      <div className="row"><h2>{title}</h2><button aria-label="Закрыть" disabled={busy} onClick={close}><X /></button></div>
      {children}
    </div>
  </dialog>
}
