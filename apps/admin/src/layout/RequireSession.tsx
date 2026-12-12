import { Navigate } from 'react-router'
import { useSession } from '@/auth/useSession'
import { Button } from '@/components/ui/button'
import { Shell } from './Shell'

/** Route guard: shell for a logged-in admin, login screen otherwise. */
export function RequireSession() {
  const session = useSession()

  switch (session.status) {
    case 'loading':
      return (
        <p role="status" className="p-6 text-sm text-muted-foreground">
          Memuat…
        </p>
      )
    case 'unauthenticated':
      return <Navigate to="/login" replace />
    case 'error':
      return (
        <main className="grid min-h-screen place-items-center p-4">
          <div className="space-y-3 text-center">
            <p>Tidak dapat memeriksa sesi. Periksa koneksi Anda.</p>
            <Button onClick={session.retry}>Coba lagi</Button>
          </div>
        </main>
      )
    case 'authenticated':
      return <Shell email={session.email} />
  }
}
