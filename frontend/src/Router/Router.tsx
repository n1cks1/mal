import { BrowserRouter, Navigate, useLocation, useRoutes } from 'react-router-dom'
import { routes } from './routes'
import { authenticated, useReauthentication, useSessionActivity } from '../shared/session'
import { ResumeSession } from '../Auth/ResumeSession'

function SessionRoutes() {
  const current = useLocation()
  const resume = useReauthentication()
  useSessionActivity()
  const publicPage = ['/login', '/register'].includes(current.pathname)
  const page = useRoutes(routes)
  if (!authenticated() && !publicPage) return <Navigate to="/login" replace state={{from: current}} />
  if (authenticated() && publicPage) return <Navigate to="/" replace />
  return <>{page}{resume && <ResumeSession />}</>
}

export function Router() {
  return <BrowserRouter><SessionRoutes /></BrowserRouter>
}
