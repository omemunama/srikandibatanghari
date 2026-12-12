import { useState } from 'react'
import type { SingletonKind } from '@sbi/shared'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { describeError } from '@/lib/errors'
import { useSingleton } from './queries'
import { SingletonForm } from './SingletonForm'
import { singletonConfigs, type SingletonItem } from './singletons'

/**
 * Loads a singleton and shows its form. The form seeds its state once and a save replaces the whole
 * record (last write wins), so it is mounted only after a fresh copy has arrived from the server:
 * never from a cached copy that a refetch is about to replace. After that, a failed background
 * refetch must not take the form away from the admin, so the first fresh copy is kept.
 */
export function SingletonPage({ kind }: { kind: SingletonKind }) {
  const query = useSingleton(kind)
  const [loaded, setLoaded] = useState<SingletonItem | null>(null)

  // Render-time latch: the first moment there is data and no fetch in flight.
  if (loaded === null && query.data !== undefined && !query.isFetching) setLoaded(query.data)

  if (loaded === null) {
    // The heading stays while loading or after a failure, so the screen is never untitled.
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">{singletonConfigs[kind].label}</h1>
        {query.isError ? (
          <Alert variant="destructive">
            <span>{describeError(query.error, 'load')}</span>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              Coba lagi
            </Button>
          </Alert>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Memuat…
          </p>
        )}
      </section>
    )
  }
  // `query.data` follows a save (the cache is set from the PUT response); `loaded` only covers the first render.
  return <SingletonForm key={kind} kind={kind} item={query.data ?? loaded} />
}
