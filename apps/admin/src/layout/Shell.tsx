import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useLogout, useSessionExpired } from '@/auth/useSession'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { adminPath, cn } from '@/lib/utils'
import { menuItems } from './menu'

export function Shell({ email }: { email: string }) {
  const expired = useSessionExpired()
  const logout = useLogout()

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="shrink-0 border-b border-border bg-card md:w-64 md:border-r md:border-b-0">
        <div className="px-4 py-4 text-base font-semibold text-primary">Srikandi Batanghari</div>
        <nav aria-label="Menu utama" className="px-2 pb-3">
          <ul className="flex flex-wrap gap-1 md:flex-col">
            {menuItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={`/${item.path}`}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-md px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      isActive ? 'bg-primary font-medium text-primary-foreground' : 'hover:bg-muted',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-3 border-b border-border bg-card px-6 py-3">
          <span className="truncate text-sm text-muted-foreground">{email}</span>
          <Button variant="outline" size="sm" onClick={() => logout.mutate()} disabled={logout.isPending}>
            Keluar
          </Button>
        </header>
        <div className="space-y-4 p-6">
          {expired && (
            <Alert>
              <span className="font-medium">Sesi berakhir, masuk lagi</span>
              {/* Full page load on purpose: the OAuth flow needs a fresh navigation. Drafts live in sessionStorage. */}
              <a href={adminPath('login')} className="font-medium underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                Ke halaman masuk
              </a>
              <span className="text-xs">Isian yang belum disimpan akan dipulihkan setelah masuk.</span>
            </Alert>
          )}
          {logout.isError && <Alert variant="destructive">Gagal keluar. Coba lagi.</Alert>}
          <main>
            <Suspense fallback={<p role="status">Memuat…</p>}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  )
}
