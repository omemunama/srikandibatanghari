import { Navigate, useSearchParams } from 'react-router'
import { useSession } from '@/auth/useSession'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

// Codes the server may pass as ?error=. Anything else gets the generic text; the raw
// value is never shown.
const MESSAGES: ReadonlyMap<string, string> = new Map([
  ['forbidden', 'Akun Google ini tidak memiliki akses admin.'],
  ['invalid_state', 'Proses masuk tidak valid atau kedaluwarsa. Silakan coba lagi.'],
  ['oauth_failed', 'Google tidak dapat memverifikasi akun Anda. Silakan coba lagi.'],
  ['rate_limited', 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'],
])
const GENERIC_MESSAGE = 'Gagal masuk. Silakan coba lagi.'

/** Full-page navigation target: the API redirects the browser to Google. */
const GOOGLE_LOGIN_PATH = '/api/auth/google'

export function LoginPage() {
  const session = useSession()
  const [params] = useSearchParams()

  if (session.status === 'authenticated') return <Navigate to="/" replace />

  const errorParam = params.get('error')
  const errorMessage = errorParam === null ? null : (MESSAGES.get(errorParam) ?? GENERIC_MESSAGE)

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-sm space-y-6 rounded-lg border border-border bg-card p-8 shadow-sm">
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-semibold">Admin Srikandi Batanghari</h1>
          <p className="text-sm text-muted-foreground">Masuk untuk mengelola konten website.</p>
        </div>
        {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}
        {session.status === 'error' ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-muted-foreground">Tidak dapat memeriksa sesi. Periksa koneksi Anda.</p>
            <Button variant="outline" onClick={session.retry}>
              Coba lagi
            </Button>
          </div>
        ) : (
          <Button asChild size="lg" className="w-full">
            <a href={GOOGLE_LOGIN_PATH}>Masuk dengan Google</a>
          </Button>
        )}
      </div>
    </main>
  )
}
