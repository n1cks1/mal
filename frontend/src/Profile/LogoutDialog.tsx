import { useMutation } from '@tanstack/react-query'
import { logout } from '../shared/api'
import { Notice, Sheet } from '../shared/UI'
import css from './Profile.module.scss'

export function LogoutDialog({close}: {close: () => void}) {
  const exit = useMutation({mutationFn: logout})
  return <Sheet title="Выйти из аккаунта?" close={close} busy={exit.isPending}>
    <Notice error={exit.error} />
    <div className="row">
      <button className={css.cancelButton} disabled={exit.isPending} onClick={close}>Отмена</button>
      <button className="danger" disabled={exit.isPending} onClick={() => exit.mutate()}>Выйти</button>
    </div>
  </Sheet>
}
