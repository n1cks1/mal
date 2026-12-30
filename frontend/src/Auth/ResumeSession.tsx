import { useMutation } from '@tanstack/react-query'
import { client, login, logout } from '../shared/api'
import { Notice, Sheet } from '../shared/UI'

export function ResumeSession() {
  const resume = useMutation({
    mutationFn: (data: FormData) => login(String(data.get('username')), String(data.get('password')), true),
    onSuccess: () => client.invalidateQueries(),
  })
  const exit = useMutation({mutationFn: logout})
  return <Sheet title="Сессия истекла" close={() => {}} busy>
    <form onSubmit={event => {
      event.preventDefault()
      resume.mutate(new FormData(event.currentTarget))
    }}>
      <p>Войдите в тот же аккаунт, чтобы продолжить работу.</p>
      <label>Логин<input name="username" autoComplete="username" required /></label>
      <label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>
      <Notice error={resume.error ?? exit.error} />
      <button className="primary" disabled={resume.isPending || exit.isPending}>Войти</button>
      <button type="button" className="danger" disabled={resume.isPending || exit.isPending} onClick={() => exit.mutate()}>Выйти</button>
    </form>
  </Sheet>
}
