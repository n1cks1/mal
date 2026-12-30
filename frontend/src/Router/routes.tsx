import { Navigate, type RouteObject } from 'react-router-dom'
import { Layout } from '../Layout/Layout'
import { Auth } from '../Auth/Auth'
import { CollectionPage } from '../Watchlist/CollectionPage'
import { Watchlist } from '../Watchlist/Watchlist'
import { Catalog, AnimePage } from '../Catalog/Catalog'
import { ProfilePage } from '../Profile/Profile'

export const routes: RouteObject[] = [
  { path: '/login', element: <Auth /> },
  { path: '/register', element: <Auth register /> },
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Watchlist /> },
      { path: 'catalog', element: <Catalog /> },
      { path: 'catalog/:slug', element: <AnimePage /> },
      { path: 'collections/:id', element: <CollectionPage /> },
      { path: 'settings', element: <ProfilePage settings /> },
      { path: 'profile', element: <ProfilePage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]
