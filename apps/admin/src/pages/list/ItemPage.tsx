import { Link, useParams } from 'react-router'
import type { ListKind } from '@sbi/shared'
import { ApiError } from '@/api/client'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { describeError } from '@/lib/errors'
import { ItemForm } from './ItemForm'
import { kindConfigs } from './kinds'
import { useItem } from './queries'

/** `/<menu>/baru`: an empty form. */
export function NewItemPage({ kind }: { kind: ListKind }) {
  return <ItemForm key="new" kind={kind} />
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
  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Memuat…
      </p>
    )
  }
  if (query.isError) {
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
  // The form seeds its state once, so it is mounted only now that the item is here, keyed by id.
  return <ItemForm key={query.data.id} kind={kind} item={query.data} />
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
  return <Loaded key={numeric} kind={kind} id={numeric} />
}
