import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { api, login } from '../shared/api'
import { validateDisplayName } from '../shared/displayName'
import { Brand, Notice } from '../shared/UI'
import css from './Auth.module.scss'

export function Auth({register = false}: {register?: boolean}) {
  const navigate = useNavigate()
  const {state} = useLocation()
  const action = useMutation({
    mutationFn: async (data: FormData) => {
      const username = String(data.get('username'))
      const password = String(data.get('password'))
      if (register) {
        await api('/auth/register', 'POST', {
          username, password, display_name: validateDisplayName(String(data.get('name'))),
        })
      }
      await login(username, password)
    },
    onSuccess: () => navigate(register ? '/' : state?.from || '/', {replace: true}),
  })
  return <main className={css.page}>
    <section className={css.card}>
      <Brand />
      <form key={String(register)} onSubmit={event => {
        event.preventDefault()
        action.mutate(new FormData(event.currentTarget))
      }}>
        <h1>{register ? 'Создать аккаунт' : 'Вход в MAL'}</h1>
        {register && <label>Имя в профиле<input name="name" autoComplete="nickname" required /></label>}
        <label>Логин<input name="username" required minLength={3} maxLength={50} autoCapitalize="none" autoComplete="username" /></label>
        <label>Пароль<input name="password" type="password" required minLength={6} maxLength={32}
          autoComplete={register ? 'new-password' : 'current-password'} /></label>
        <Notice error={action.error} />
        <button className="primary" disabled={action.isPending}>{register ? 'Зарегистрироваться' : 'Войти'}</button>
        <p>{register && "Уже есть аккаунт? "}<Link to={register ? '/login' : '/register'} state={state} onClick={() => action.reset()}>
          {register ? 'Войти' : 'Создать аккаунт'}
        </Link></p>
      </form>
    </section>
  </main>
}
