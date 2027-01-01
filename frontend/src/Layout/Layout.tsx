import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, ChevronDown, Clapperboard, ListVideo, LogOut, Search, Settings, Star, UserRound } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Avatar, Brand, Notice, ToastProvider } from '../shared/UI'
import { api, statuses, useProfile, type FavoriteList, type Profile } from '../shared/api'
import { CatalogSearch } from '../Catalog/Catalog'
import { useDesktop } from './useDesktop'
import { LogoutDialog } from '../Profile/LogoutDialog'
import css from './Layout.module.scss'

function Dropdown({id, label, active, destination, children}: {
  id: string; label: ReactNode; active: boolean; destination?: string; children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const mobileFavorite = !useDesktop() && !!destination
  const navigate = useNavigate()
  const holdTimer = useRef<number | undefined>(undefined)
  const held = useRef(false)
  function cancelHold() {
    window.clearTimeout(holdTimer.current)
  }
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const {pathname} = useLocation()
  useEffect(() => cancelHold, [pathname, mobileFavorite])
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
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
  }, [open])
  return <div ref={container} className={css[id]} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <div className={destination && !mobileFavorite ? css.splitTrigger : undefined}>
      {destination && !mobileFavorite && <Link to={destination} className={css.trigger} data-active={active}
        onClick={() => setOpen(false)}>{label}</Link>}
      <button ref={trigger} className={css.trigger} aria-expanded={open}
        aria-label={destination && !mobileFavorite ? 'Мои списки' : undefined}
        aria-controls={id} data-active={(!destination || mobileFavorite) && active}
        onPointerDown={event => {
          if (!mobileFavorite || !event.isPrimary || event.button !== 0) return
          held.current = false
          event.currentTarget.setPointerCapture(event.pointerId)
          holdTimer.current = window.setTimeout(() => {
            held.current = true
            setOpen(true)
          }, 500)
        }}
        onPointerUp={cancelHold} onPointerCancel={cancelHold} onLostPointerCapture={cancelHold}
        onContextMenu={event => {
          if (mobileFavorite) event.preventDefault()
        }}
        onKeyDown={event => {
          if (mobileFavorite && event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        onClick={event => {
          if (mobileFavorite && destination) {
            if (held.current && event.detail > 0) return
            setOpen(false)
            navigate(destination)
          } else {
            setOpen(!open)
          }
        }}>
        {(!destination || mobileFavorite) && label}{!mobileFavorite && <ChevronDown size={16} />}
      </button>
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
  useEffect(() => {
    if (!opensStatus) window.scrollTo(0, 0)
  }, [pathname, opensStatus])
  return <ToastProvider>
    <header className={css.header}><div>
      {desktop && <Link to="/" onClick={() => setListOpenedBy(undefined)}><Brand /></Link>}
      <nav aria-label="Главное меню">
        <Dropdown id="lists" destination={animeIsFavorite ? '/' : undefined}
          active={inLists && (hasList || !desktop)}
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
        <NavLink to="/profile"><UserRound size={20} />Профиль</NavLink>
      </nav>
      {desktop && <Dropdown id="user" active={pathname === '/profile' || pathname === '/settings'}
        label={<><span>{profile.data?.display_name}</span><Avatar profile={profile.data} /></>}>
        <NavLink to="/profile"><UserRound size={19} />Профиль</NavLink>
        <NavLink to="/settings"><Settings size={19} />Настройки</NavLink>
        <hr />
        <button onClick={() => setConfirmLogout(true)}><LogOut size={19} />Выйти</button>
      </Dropdown>}
    </div></header>
    {confirmLogout && <LogoutDialog close={() => setConfirmLogout(false)} />}
    <main>
      {pathname !== '/catalog' && !/^\/profile\/?$/i.test(pathname) && <div className={inAnimeList ? undefined : css.desktopSearch}>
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
