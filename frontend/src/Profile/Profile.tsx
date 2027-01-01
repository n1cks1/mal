import { Link } from 'react-router-dom'
import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Camera, ChevronRight, LogOut, Palette, Pencil, Trash2 } from 'lucide-react'
import { api, client, logout, useProfile } from '../shared/api'
import { trimDisplayName, validateDisplayName } from '../shared/displayName'
import { Avatar, Notice, Sheet, Toast, useToast } from '../shared/UI'
import { AnimeStats } from './AnimeStats'
import { LogoutDialog } from './LogoutDialog'
import { AvatarDialog } from './AvatarDialog'
import css from './Profile.module.scss'

type Action = {path: string; method: string; body?: unknown}

export function ProfilePage({settings = false}: {settings?: boolean}) {
  const passwordForm = useRef<HTMLFormElement>(null)
  const [confirmPassword, setConfirmPassword] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const profile = useProfile()
  const [preview, setPreview] = useState(false)
  const [sameName, setSameName] = useState(false)
  const [editing, setEditing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingPhoto, setDeletingPhoto] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const toast = useToast()
  const save = useMutation({
    mutationFn: async ({path, method, body}: Action) => {
      if (method === 'PATCH') {
        const display_name = validateDisplayName(String(body))
        return api('/users/me', method, {display_name})
      }
      return api('/users/me' + path, method, body)
    },
    onSuccess: async (_, action) => {
      if (action.method === 'DELETE' && !action.path) return logout()
      await client.invalidateQueries({queryKey: ['profile']})
      if (action.method === 'PATCH') setEditing(false)
      if (action.path === '/avatar') {
        setDeletingPhoto(false)
        toast('Фото удалено')
        return
      }
      toast(action.path === '/password' ? 'Пароль изменён' : 'Профиль обновлён')
    },
  })
  function cancelPasswordChange() {
    save.reset()
    setConfirmPassword(false)
  }

  function changePassword() {
    const form = passwordForm.current
    if (!form) return
    const body = Object.fromEntries(new FormData(form))
    save.mutate({path: '/password', method: 'PUT', body}, {onSuccess: () => {
      form.reset()
      setConfirmPassword(false)
    }})
  }

  function cancelDeletion() {
    save.reset()
    setDeleting(false)
  }

  if (!profile.data) return <Notice error={profile.error} retry={() => profile.refetch()} />
  const user = profile.data
  return <div className={css.page}>
    <div className={css.heading}>
      <h1>{settings ? 'Настройки' : 'Профиль'}</h1>
      {!settings && <button className={css.previewLabel} disabled={save.isPending} onClick={() => {
        save.reset()
        setEditing(false)
        setPreview(!preview)
      }}>{preview ? 'Вернуться к редактированию' : 'Как выглядит ваш профиль'}</button>}
    </div>
    {!settings && <section>
      <div className={css.identity} data-preview={preview}>
        <Avatar profile={user} />
        {!editing && <div className={css.name}>
          {!preview && <small>Отображаемое имя</small>}
          <h2>{user.display_name}</h2>
          {!preview && <><small>Логин (username)</small><span>{user.username}</span></>}
        </div>}
        {!preview && (editing ? <form className={css.editor} onSubmit={event => {
          event.preventDefault()
          const name = trimDisplayName(String(new FormData(event.currentTarget).get('name')))
          if (name === user.display_name) {
            setSameName(true)
            return
          }
          save.mutate({path: '', method: 'PATCH', body: name})
        }}>
          <label>Отображаемое имя
            <input name="name" autoFocus placeholder="Введите имя" disabled={save.isPending}
              onChange={() => {
                setSameName(false)
                if (save.error) save.reset()
              }} />
          </label>
          {sameName && <small role="alert">Это имя уже указано в профиле. Введите другое.</small>}
          <small>От 3 до 50 символов</small>
          <Notice error={save.error} />
          <div className="row">
            <button type="button" disabled={save.isPending} onClick={() => {
              save.reset()
              setEditing(false)
            }}>Отменить</button>
            <button className="primary" disabled={save.isPending}>Сохранить</button>
          </div>
        </form> : <div className={css.actions}>
          <button disabled={save.isPending} onClick={() => {
            save.reset()
            setSameName(false)
            setEditing(true)
          }}><Pencil size={17} />Изменить имя</button>
          <button disabled={save.isPending} onClick={() => {
            save.reset()
            setUploading(true)
          }}><Camera size={17} />Загрузить фото</button>
          {user.avatar_url && <button disabled={save.isPending}
            onClick={() => {
              save.reset()
              setDeletingPhoto(true)
            }}>
            <Trash2 size={16} />Удалить фото
          </button>}
        </div>)}
        <AnimeStats />
      </div>
      {deletingPhoto && <Sheet title="Удалить фото профиля?" busy={save.isPending}
        close={() => setDeletingPhoto(false)}>
        {save.error && <Toast error close={save.reset} />}
        <div className="row">
          <button disabled={save.isPending} onClick={() => setDeletingPhoto(false)}>Отмена</button>
          <button className="danger" disabled={save.isPending}
            onClick={() => save.mutate({path: '/avatar', method: 'DELETE'})}>Удалить фото</button>
        </div>
      </Sheet>}
      {uploading && <AvatarDialog close={() => setUploading(false)} onUploaded={() => {
        setUploading(false)
        toast('Фото обновлено')
      }} />}
    </section>}
    {settings && <section>
      <form ref={passwordForm} onSubmit={event => {
        event.preventDefault()
        if (save.isPending) return
        save.reset()
        setConfirmPassword(true)
      }}>
        <h2>Смена пароля</h2>
        <label>Текущий пароль<input name="current_password" type="password" autoComplete="current-password" required /></label>
        <label>Новый пароль<input name="new_password" type="password" autoComplete="new-password" minLength={6} maxLength={32} required /></label>
        <button disabled={save.isPending}>Изменить пароль</button>
      </form>
    </section>}
    {settings && <section>
      <Link to="/settings/personalization" className={css.settingsLink}>
        <Palette size={22} />
        <span><strong>Персонализация</strong><small>Оформление приложения</small></span>
        <ChevronRight size={20} />
      </Link>
    </section>}
    {settings && <div className="row">
      <button onClick={() => setConfirmLogout(true)}><LogOut size={18} />Выйти</button>
      <button className="danger" onClick={() => {save.reset(); setDeleting(true)}}>Удалить аккаунт</button>
    </div>}
    {settings && confirmPassword && <Sheet title="Изменить пароль?" busy={save.isPending} close={cancelPasswordChange}>
      {save.error && <Toast error close={save.reset} />}
      <div className="row">
        <button className={css.cancelButton} disabled={save.isPending} onClick={cancelPasswordChange}>Отмена</button>
        <button className="primary" disabled={save.isPending} onClick={changePassword}>Изменить пароль</button>
      </div>
    </Sheet>}
    {!editing && !deleting && !deletingPhoto && !confirmPassword && save.error && <Toast error close={save.reset} />}
    {confirmLogout && <LogoutDialog close={() => setConfirmLogout(false)} />}
    {deleting && <Sheet title="Удалить аккаунт?" busy={save.isPending} close={cancelDeletion}>
      <form onSubmit={event => {
        event.preventDefault()
        const password = new FormData(event.currentTarget).get('password')
        save.mutate({path: '', method: 'DELETE', body: {password}})
      }}>
        <p>Ваш список, категории и фото будут удалены.</p>
        <label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>
        <Notice error={save.error} />
        <button className="danger" disabled={save.isPending}>Удалить аккаунт</button>
        <button type="button" className={css.cancelButton} disabled={save.isPending}
          onClick={cancelDeletion}>Отмена</button>
      </form>
    </Sheet>}
  </div>
}
