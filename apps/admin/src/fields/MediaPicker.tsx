import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { MAX_UPLOAD_BYTES } from '@sbi/shared'
import { apiFetch } from '@/api/client'
import { Button } from '@/components/ui/button'
import { describeError } from '@/lib/errors'
import { resizeImage } from '@/lib/resize'
import { cn } from '@/lib/utils'

export type MediaItem = {
  id: number
  key: string
  mime: string
  size: number
  width: number | null
  height: number | null
  createdAt: number
  url: string
  inUse?: boolean
}

export const MEDIA_KEY = ['media'] as const

const UPLOAD_KEY = ['media', 'upload'] as const

export function useMediaUploading() {
  return useIsMutating({ mutationKey: UPLOAD_KEY }) > 0
}

type Props = {
  id: string
  /** Id of the element that names this field. */
  labelledBy: string
  value: number | null
  onChange: (id: number | null) => void
  invalid?: boolean
  describedBy?: string
  fit?: 'cover' | 'contain'
}

/** Thrown for problems found before anything is sent; the text is already Indonesian. */
class UploadRefused extends Error {}

const ACCEPT = 'image/jpeg,image/png,image/webp'
const NOT_AN_IMAGE = 'Berkas harus berupa gambar JPEG, PNG, atau WebP. SVG tidak diterima.'

async function prepare(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new UploadRefused(NOT_AN_IMAGE)
  let blob: Blob
  try {
    // Always shrink in the browser first (longest side 2400 px); the server limit is 10 MB.
    blob = await resizeImage(file)
  } catch (err) {
    if (err instanceof RangeError) throw new UploadRefused('Gambar tidak memiliki piksel. Pilih gambar lain.')
    throw new UploadRefused('Berkas tidak dapat dibaca sebagai gambar. Coba gambar lain.')
  }
  if (blob.size > MAX_UPLOAD_BYTES) throw new UploadRefused('Ukuran gambar masih melebihi 10 MB setelah diperkecil. Pilih gambar lain.')
  return blob
}

function dimensions(item: MediaItem): string {
  return item.width && item.height ? `${item.width}×${item.height}` : 'ukuran tidak diketahui'
}

/**
 * Pick an image from the media library or upload a new one. Uploads go through
 * resizeImage first. The item's alternative text is a separate text field of
 * the form (it is per item and per language, not part of the media row).
 */
export function MediaPicker({ id, labelledBy, value, onChange, invalid, describedBy, fit = 'cover' }: Props) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const statusId = useId()

  const library = useQuery({
    queryKey: MEDIA_KEY,
    queryFn: async () => (await apiFetch<{ items: MediaItem[] }>('/api/admin/media')).items,
    enabled: open || value !== null,
  })
  const selected = value === null ? undefined : library.data?.find((m) => m.id === value)

  const upload = useMutation({
    mutationKey: UPLOAD_KEY,
    mutationFn: async (file: File) => {
      const blob = await prepare(file)
      const body = new FormData()
      body.append('file', blob, 'gambar')
      return (await apiFetch<{ item: MediaItem }>('/api/admin/media', { method: 'POST', body })).item
    },
    onMutate: () => setMessage(null),
    onSuccess: (item) => {
      queryClient.setQueryData<MediaItem[]>(MEDIA_KEY, (old) => [item, ...(old ?? []).filter((m) => m.id !== item.id)])
      onChange(item.id)
    },
    onError: (err) => setMessage(err instanceof UploadRefused ? err.message : describeError(err, 'upload')),
  })

  return (
    <div role="group" id={id} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={invalid || undefined} className="space-y-3">
      <div className="flex items-center gap-4">
        <div className={cn('grid size-24 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted text-xs text-muted-foreground', invalid ? 'border-destructive' : 'border-border')}>
          {selected ? (
            <img src={selected.url} alt="Gambar terpilih" className={cn('size-full', fit === 'contain' ? 'object-contain p-2' : 'object-cover')} />
          ) : value !== null ? (
            <span>Gambar #{value}</span>
          ) : (
            <span>Belum ada</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={upload.isPending} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Pilih dari pustaka
          </Button>
          <label className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-card px-3 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:bg-muted has-[:disabled]:opacity-50">
            Unggah gambar baru
            <input
              type="file"
              accept={ACCEPT}
              className="sr-only"
              disabled={upload.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) upload.mutate(file)
              }}
            />
          </label>
          {value !== null && (
            <Button type="button" variant="ghost" size="sm" disabled={upload.isPending} onClick={() => onChange(null)}>
              Hapus gambar
            </Button>
          )}
        </div>
      </div>

      <div id={statusId} aria-live="polite">
        {upload.isPending && <p role="status" className="text-sm text-muted-foreground">Mengunggah gambar…</p>}
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
      </div>

      {open && (
        <div className="rounded-md border border-border bg-card p-3">
          {library.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">Memuat pustaka…</p>
          ) : library.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {describeError(library.error, 'load')}{' '}
              <button type="button" className="underline" onClick={() => void library.refetch()}>
                Coba lagi
              </button>
            </p>
          ) : library.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Pustaka masih kosong. Unggah gambar baru.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {library.data.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={upload.isPending}
                    aria-pressed={item.id === value}
                    aria-label={`Pilih gambar ${item.id} (${dimensions(item)})`}
                    onClick={() => {
                      onChange(item.id)
                      setOpen(false)
                    }}
                    className={cn(
                      'block aspect-square w-full overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      item.id === value ? 'border-primary' : 'border-transparent hover:border-border',
                    )}
                  >
                    <img src={item.url} alt="" loading="lazy" className={cn('size-full', fit === 'contain' ? 'object-contain p-2' : 'object-cover')} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
