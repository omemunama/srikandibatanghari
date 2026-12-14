import { useState } from 'react'
import { Link, useParams } from 'react-router'
import type { ListKind } from '@sbi/shared'
import { ApiError } from '@/api/client'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { describeError } from '@/lib/errors'
import { ItemForm } from './ItemForm'
import { kindConfigs, type AdminItem } from './kinds'
import { useItem } from './queries'

/** `/<menu>/baru`: an empty form. */
export function NewItemPage({ kind }: { kind: ListKind }) {
  return <ItemForm key={kind} kind={kind} />
}

function BackLink({ kind }: { kind: ListKind }) {
  return (
    <Link to={`/${kindConfigs[kind].path}`} className="text-sm text-primary underline">
      ← Kembali ke daftar
    </Link>
  )
}

function Loaded({ kind, id }: { kind: ListKind; id: number }) {
  const query = useItem(kind, id)
  // The form takes its defaults once. Wait for this visit's response, not a cached
  // item, and keep edits mounted if a later background refresh fails.
  const [loaded, setLoaded] = useState<AdminItem | null>(null)
  if (!loaded && query.isSuccess && query.isFetchedAfterMount) setLoaded(query.data)
  if (loaded) return <ItemForm kind={kind} item={query.data ?? loaded} />
  if (!query.isError) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Memuat…
      </p>
    )
  }
  const missing = query.error instanceof ApiError && query.error.status === 404
  return (
    <div className="space-y-3">
      <BackLink kind={kind} />
      {missing ? (
        <p role="alert">Item tidak ditemukan. Mungkin sudah dihapus.</p>
      ) : (
        <Alert variant="destructive">
          <span>{describeError(query.error, 'load')}</span>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Coba lagi
          </Button>
        </Alert>
      )}
    </div>
  )
}

/** `/<menu>/:id`: the form for a saved item. */
export function EditItemPage({ kind }: { kind: ListKind }) {
  const { id } = useParams()
  const numeric = id !== undefined && /^[1-9]\d{0,14}$/.test(id) ? Number(id) : null
  if (numeric === null) {
    return (
      <div className="space-y-3">
        <BackLink kind={kind} />
        <p role="alert">Item tidak ditemukan.</p>
      </div>
    )
  }
  return <Loaded key={`${kind}:${numeric}`} kind={kind} id={numeric} />
}
