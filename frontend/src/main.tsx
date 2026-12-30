import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { client } from './shared/api'
import { Router } from './Router/Router'
import './base.scss'

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><Router /></QueryClientProvider>
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(console.error)
}
