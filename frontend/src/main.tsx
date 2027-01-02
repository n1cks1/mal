import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { client } from './shared/api'
import { Router } from './Router/Router'
import { PwaUpdateToast } from './pwa/PwaUpdateToast'
import './base.scss'

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <Router />
    <PwaUpdateToast />
  </QueryClientProvider>
)
