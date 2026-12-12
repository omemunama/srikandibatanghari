import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import type { ListKind } from '@sbi/shared'
import { apiFetch, ApiError } from '@/api/client'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { isTranslationIncomplete, kindConfigs, kindMeta, previewUrl, type AdminItem } from './kinds'
import { itemKey, listKey, useItems } from './queries'

type Notice = { tone: 'success' | 'error'; text: string }

const rowButton = 'h-8 px-2 text-sm'

/** The list screen of one content kind: rows, reorder, delete, links to create, edit and preview. */
export function ListPage({ kind }: { kind: ListKind }) {
  const config = kindConfigs[kind]
  const meta = kindMeta[kind]
  const queryClient = useQueryClient()
  const query = useItems(kind)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [deleting, setDeleting] = useState<AdminItem | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: listKey(kind) })
  const titleOf = (item: AdminItem) => meta.titleOf(item) || '(Tanpa judul)'

  const reorder = useMutation({
    mutationFn: (ids: number[]) =>
      apiFetch(`/api/admin/${kind}/reorder`, { method: 'PUT', body: JSON.stringify({ ids }) }),
    onMutate: async (ids) => {
      setNotice(null)
      await queryClient.cancelQueries({ queryKey: listKey(kind) })
      const previous = queryClient.getQueryData<AdminItem[]>(listKey(kind))
      if (previous) {
        const byId = new Map(previous.map((item) => [item.id, item]))
        queryClient.setQueryData(listKey(kind), ids.flatMap((id) => byId.get(id) ?? []))
      }
      return { previous }
    },
    onError: (err, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(listKey(kind), context.previous)
      setNotice({ tone: 'error', text: `Urutan tidak tersimpan. ${describeError(err, 'reorder')}` })
    },
    // Success or not, the server's order is the truth.
    onSettled: refresh,
  })

  const remove = useMutation({
    mutationFn: (item: AdminItem) => apiFetch(`/api/admin/${kind}/${item.id}`, { method: 'DELETE' }),
    onSuccess: (_data, item) => {
      setDeleting(null)
      setNotice({ tone: 'success', text: `"${titleOf(item)}" dihapus.` })
      queryClient.removeQueries({ queryKey: itemKey(kind, item.id) })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 404) {
        // Already gone (another admin, another tab): nothing left to confirm.
        setDeleting(null)
        setNotice({ tone: 'error', text: describeError(err, 'delete') })
      } else {
        setDeleteError(describeError(err, 'delete'))
      }
    },
    onSettled: refresh,
  })

  const items = query.data
  const busy = reorder.isPending || remove.isPending

  function move(index: number, by: -1 | 1) {
    if (!items) return
    const ids = items.map((i) => i.id)
    const target = index + by
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]
    reorder.mutate(ids)
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{config.label}</h1>
        <Button asChild>
          <Link to={`/${config.path}/baru`}>Tambah {meta.singular}</Link>
        </Button>
      </div>

      <div aria-live="polite">
        {notice &&
          (notice.tone === 'error' ? (
            <Alert variant="destructive">{notice.text}</Alert>
          ) : (
            <p role="status" className="rounded-md border border-primary/30 bg-primary/10 px-4 py-2 text-sm text-primary">
              {notice.text}
            </p>
          ))}
      </div>

      {query.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Memuat…
        </p>
      ) : query.isError ? (
        <Alert variant="destructive">
          <span>{describeError(query.error, 'load')}</span>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Coba lagi
          </Button>
        </Alert>
      ) : items && items.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-card p-8 text-center">
          <p className="mb-3 text-muted-foreground">Belum ada {meta.singular}.</p>
          <Button asChild>
            <Link to={`/${config.path}/baru`}>Tambah {meta.singular} pertama</Link>
          </Button>
        </div>
      ) : (
        <ol aria-label={`Daftar ${config.label}`} className="divide-y divide-border rounded-md border border-border bg-card">
          {items?.map((item, index) => {
            const title = titleOf(item)
            const subtitle = meta.subtitleOf(item)
            const published = item.status === 'published'
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span data-testid="row-title" className="truncate font-medium">
                      {title}
                    </span>
                    <Badge variant={published ? 'success' : 'neutral'}>
                      {published ? meta.statusLabels.published : meta.statusLabels.draft}
                    </Badge>
                    {isTranslationIncomplete(kind, item) && <Badge variant="warning">terjemahan belum lengkap</Badge>}
                  </div>
                  {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    variant="outline"
                    className={cn(rowButton)}
                    aria-label={`Naikkan ${title}`}
                    disabled={busy || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <span aria-hidden="true">↑</span>
                  </Button>
                  <Button
                    variant="outline"
                    className={cn(rowButton)}
                    aria-label={`Turunkan ${title}`}
                    disabled={busy || index === items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <span aria-hidden="true">↓</span>
                  </Button>
                  <Button variant="ghost" className={rowButton} asChild>
                    <a href={previewUrl(kind, item, 'id')} target="_blank" rel="noopener noreferrer" aria-label={`Pratinjau ${title}`}>
                      Pratinjau
                    </a>
                  </Button>
                  <Button variant="outline" className={rowButton} asChild>
                    <Link to={`/${config.path}/${item.id}`} aria-label={`Ubah ${title}`}>
                      Ubah
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    className={cn(rowButton, 'text-destructive')}
                    aria-label={`Hapus ${title}`}
                    disabled={busy}
                    onClick={() => {
                      setDeleteError(null)
                      setDeleting(item)
                    }}
                  >
                    Hapus
                  </Button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {deleting && (
        <ConfirmDialog
          title={`Hapus ${meta.singular}?`}
          description={
            <>
              <p>
                <strong>{titleOf(deleting)}</strong> akan dihapus bersama terjemahannya. Tindakan ini tidak dapat dibatalkan.
              </p>
              {deleting.status === 'published' && <p className="mt-2">Item ini sedang terbit; halaman di situs akan hilang.</p>}
            </>
          }
          confirmLabel="Hapus"
          pending={remove.isPending}
          error={deleteError}
          onConfirm={() => remove.mutate(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </section>
  )
}
