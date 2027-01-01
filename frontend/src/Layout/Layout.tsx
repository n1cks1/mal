import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, ChevronDown, ChevronUp, Clapperboard, ListVideo, LogOut, Search, Settings, Star, UserRound } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Avatar, Brand, Notice, ToastProvider } from '../shared/UI'
import { api, statuses, useProfile, type FavoriteList, type Profile } from '../shared/api'
import { CatalogSearch } from '../Catalog/Catalog'
import { useDesktop } from './useDesktop'
import { LogoutDialog } from '../Profile/LogoutDialog'
import css from './Layout.module.scss'

function Dropdown({id, label, active, destination, hint, children}: {
  id: string; label: ReactNode; active: boolean; destination?: string; hint?: string; children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const pressToNavigate = !useDesktop() && !!destination
  const navigate = useNavigate()
  const press = useRef<{id: number; x: number; y: number; timer: number} | null>(null)
  const suppressClick = useRef(false)
  const focusMenu = useRef(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const {pathname, search} = useLocation()
  const finishPress = useCallback(() => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }, [])
  const cancelPress = useCallback(() => {
    if (!press.current) return
    suppressClick.current = true
    finishPress()
  }, [finishPress])
  useEffect(() => {
    setOpen(false)
    return cancelPress
  }, [pathname, search, pressToNavigate, cancelPress])
  useEffect(() => {
    if (!pressToNavigate) return
    function scroll(event: Event) {
      if (event.target instanceof Node && container.current?.contains(event.target)) return
      cancelPress()
      setOpen(false)
    }
    function blur() {
      cancelPress()
      setOpen(false)
    }
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('blur', blur)
    }
  }, [pressToNavigate, cancelPress])
  useEffect(() => {
    if (!open) return
    if (focusMenu.current) {
      focusMenu.current = false
      container.current?.querySelector<HTMLElement>('#' + id + ' a, #' + id + ' button:not(:disabled)')?.focus()
    }
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) {
        cancelPress()
        setOpen(false)
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        cancelPress()
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open, id, cancelPress])
  return <div ref={container} className={css[id]} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      cancelPress()
      setOpen(false)
    }
  }}>
    <div className={destination && !pressToNavigate ? css.splitTrigger : undefined}>
      {destination && !pressToNavigate && <Link to={destination} className={css.trigger} data-active={active}
        onClick={() => setOpen(false)}>{label}</Link>}
      <button ref={trigger} className={css.trigger} aria-expanded={open}
        aria-label={destination && !pressToNavigate ? 'Мои списки' : undefined}
        aria-describedby={pressToNavigate && hint ? id + '-hint' : undefined}
        title={pressToNavigate ? hint : undefined}
        aria-controls={open ? id : undefined} data-active={(!destination || pressToNavigate) && active}
        onPointerDown={event => {
          if (!pressToNavigate || !event.isPrimary || event.button !== 0) return
          finishPress()
          suppressClick.current = false
          const {pointerId: id, clientX: x, clientY: y} = event
          event.currentTarget.setPointerCapture(id)
          const timer = window.setTimeout(() => {
            if (press.current?.id !== id) return
            suppressClick.current = true
            setOpen(true)
          }, 500)
          press.current = {id, x, y, timer}
        }}
        onPointerMove={event => {
          const start = press.current
          if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) {
            cancelPress()
          }
        }}
        onPointerUp={event => {
          if (press.current?.id === event.pointerId) finishPress()
        }}
        onPointerCancel={event => {
          if (press.current?.id === event.pointerId) cancelPress()
        }}
        onLostPointerCapture={event => {
          if (press.current?.id === event.pointerId) cancelPress()
        }}
        onContextMenu={event => {
          if (pressToNavigate) event.preventDefault()
        }}
        onKeyDown={event => {
          if (pressToNavigate && ['ArrowDown', 'ArrowUp', 'ContextMenu'].includes(event.key)) {
            event.preventDefault()
            if (open) container.current?.querySelector<HTMLElement>('#' + id + ' a, #' + id + ' button:not(:disabled)')?.focus()
            else {
              focusMenu.current = true
              setOpen(true)
            }
          }
        }}
        onClick={event => {
          if (pressToNavigate && destination) {
            if (suppressClick.current && event.detail > 0) {
              suppressClick.current = false
              return
            }
            setOpen(false)
            navigate(destination)
          } else {
            setOpen(!open)
          }
        }}>
        {(!destination || pressToNavigate) && label}{!pressToNavigate && <ChevronDown size={16} />}
      </button>
      {pressToNavigate && hint && <span id={id + '-hint'} className={css.srOnly}>{hint}</span>}
    </div>
    {open && <div id={id} className={css.menu} onClick={() => setOpen(false)}>{children}</div>}
  </div>
}

export function Layout() {
  const desktop = useDesktop()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const profile = useProfile()
  const {pathname, search} = useLocation()
  const queryClient = useQueryClient()
  const accountId = profile.data?.id
  const [listOpenedBy, setListOpenedBy] = useState<number>()
  const animeIsFavorite = profile.data?.favorite_list === 'anime'
  const params = new URLSearchParams(search)
  const opensAnime = pathname === '/' && params.get('list') === 'anime'
  const status = params.get('status')
  const opensStatus = pathname === '/' && status !== null && Object.hasOwn(statuses, status)
  const hasList = opensAnime || opensStatus || animeIsFavorite || (accountId !== undefined && listOpenedBy === accountId)
  const saveFavorite = useMutation({
    mutationFn: (favorite_list: FavoriteList) =>
      api<{favorite_list: FavoriteList}>('/users/me/favorite-list', 'PUT', {favorite_list}),
    onSuccess: async ({favorite_list}) => {
      if (favorite_list === null && animeIsFavorite && inLists) {
        setListOpenedBy(accountId)
      }
      await queryClient.cancelQueries({queryKey: ['profile']})
      queryClient.setQueryData<Profile>(['profile'], current => current && {...current, favorite_list})
    },
  })
  const inLists = pathname === '/' || pathname.startsWith('/collections/')
  const inAnimeList = inLists && (pathname !== '/' || hasList)
  const inSettings = /^\/settings(?:\/|$)/i.test(pathname)
  const inProfile = /^\/profile(?:\/|$)/i.test(pathname)
  const accountActive = inProfile || inSettings
  const [lastAccountSection, setLastAccountSection] = useState<'profile' | 'settings'>('profile')
  const accountSection = inSettings ? 'settings' : inProfile ? 'profile' : lastAccountSection
  const accountLabel = accountSection === 'settings' ? 'Настройки' : 'Профиль'
  const AccountIcon = accountSection === 'settings' ? Settings : UserRound
  useEffect(() => {
    if (inSettings) setLastAccountSection('settings')
    else if (inProfile) setLastAccountSection('profile')
  }, [inSettings, inProfile])
  useEffect(() => {
    if (!opensStatus) window.scrollTo(0, 0)
  }, [pathname, opensStatus])
  const accountMenu = <>
    <NavLink to="/profile"><UserRound size={19} />Профиль</NavLink>
    <NavLink to="/settings"><Settings size={19} />Настройки</NavLink>
    <hr />
    <button onClick={() => setConfirmLogout(true)}><LogOut size={19} />Выйти</button>
  </>
  return <ToastProvider>
    <header className={css.header}><div>
      {desktop && <Link to="/" onClick={() => setListOpenedBy(undefined)}><Brand /></Link>}
      <nav aria-label="Главное меню">
        <Dropdown id="lists" destination={animeIsFavorite ? '/' : undefined}
          active={inLists && (hasList || !desktop)}
          hint={animeIsFavorite ? "Нажмите, чтобы открыть список. Удерживайте или нажмите стрелку вверх/вниз, чтобы открыть меню." : undefined}
          label={<><ListVideo size={20} />{hasList ? 'Аниме' : 'Мои списки'}</>}>
          <div className={css.listRow}>
            <Link to="/" onClick={() => setListOpenedBy(accountId)}
              aria-current={hasList ? 'page' : undefined}>
              <Clapperboard size={19} />Аниме
            </Link>
            <button className={css.favorite} type="button" aria-label="Избранный список «Аниме»"
              title={animeIsFavorite ? 'Убрать из избранного' : 'Открывать при входе'}
              aria-pressed={animeIsFavorite} aria-disabled={!profile.data || saveFavorite.isPending}
              onClick={event => {
                event.stopPropagation()
                if (profile.data && !saveFavorite.isPending) saveFavorite.mutate(animeIsFavorite ? null : 'anime')
              }}>
              <Star size={18} fill={animeIsFavorite ? 'currentColor' : 'none'} />
            </button>
          </div>
          <div className={css.listRow}>
            <button disabled><BookOpen size={19} />Манга<small>Скоро</small></button>
            <button className={css.favorite} type="button" disabled aria-label="Избранный список «Манга»">
              <Star size={18} />
            </button>
          </div>
          {saveFavorite.error && <div className={css.favoriteError}><Notice error={saveFavorite.error} /></div>}
        </Dropdown>
        <NavLink to="/catalog"><Search size={20} />Каталог</NavLink>
        {!desktop && <Dropdown id="profileMenu" destination={'/' + accountSection} active={accountActive}
          hint={'Нажмите, чтобы открыть ' + accountLabel.toLowerCase() + '. Удерживайте или нажмите стрелку вверх/вниз, чтобы открыть меню.'}
          label={<><AccountIcon size={20} /><span className={css.profileLabel}>{accountLabel}<ChevronUp className={css.menuIndicator} aria-hidden="true" /></span></>}>
          {accountMenu}
        </Dropdown>}
      </nav>
      {desktop && <Dropdown id="user" active={accountActive}
        label={<><span>{profile.data?.display_name}</span><Avatar profile={profile.data} /></>}>
        {accountMenu}
      </Dropdown>}
    </div></header>
    {confirmLogout && <LogoutDialog close={() => setConfirmLogout(false)} />}
    <main>
      {pathname !== '/catalog' && !inProfile && !inSettings && <div className={inAnimeList ? undefined : css.desktopSearch}>
        <CatalogSearch key={pathname} inline animeList={inAnimeList} />
      </div>}
      {pathname === '/' && !hasList
        ? <div className={css.empty}>
          {profile.error ? <Notice error={profile.error} retry={() => profile.refetch()} /> : profile.data && <div>
            <h1>Выберите свой список</h1>
            <p>Выберите список в меню «Мои списки». Нажмите на звёздочку рядом с ним, чтобы открывать этот список при каждом входе.</p>
          </div>}
        </div>
        : <Outlet />}
    </main>
  </ToastProvider>
}
