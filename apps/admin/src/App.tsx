import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { isListKind, type ListKind } from '@sbi/shared/kinds'
import { RequireSession } from '@/layout/RequireSession'
import { defaultMenuPath, menuItems } from '@/layout/menu'
import { createQueryClient } from '@/lib/queryClient'
import { LoginPage } from '@/pages/Login'
import { pageFor } from '@/pages/registry'

const EditItemPage = lazy(() => import('@/pages/list/ItemPage').then((m) => ({ default: m.EditItemPage })))
const NewItemPage = lazy(() => import('@/pages/list/ItemPage').then((m) => ({ default: m.NewItemPage })))

export function AppRoutes() {
  return (
    <Routes>
      <Route path="login" element={<LoginPage />} />
      <Route element={<RequireSession />}>
        <Route index element={<Navigate to={`/${defaultMenuPath}`} replace />} />
        {menuItems.map((item) => (
          <Route key={item.path} path={item.path} element={pageFor(item.kind)} />
        ))}
        {menuItems.filter((item) => isListKind(item.kind)).flatMap((item) => {
          const kind = item.kind as ListKind
          return [
            <Route key={`${item.path}/baru`} path={`${item.path}/baru`} element={<NewItemPage kind={kind} />} />,
            <Route key={`${item.path}/:id`} path={`${item.path}/:id`} element={<EditItemPage kind={kind} />} />,
          ]
        })}
        <Route path="*" element={<p>Halaman tidak ditemukan</p>} />
      </Route>
    </Routes>
  )
}

export function App() {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      {/* Vite `base` is /admin/; the Worker serves index.html for any extension-less /admin/* path. */}
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  )
}
