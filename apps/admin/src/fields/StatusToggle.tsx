import { useId } from 'react'
import type { Status } from '@sbi/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { StatusLabels } from '@/pages/list/kinds'

type Props = {
  /** Status stored on the server; null while the item has never been saved. */
  saved: Status | null
  labels: StatusLabels
  /** False while the Indonesian field needed to publish is empty. */
  canPublish: boolean
  /** Why publishing is blocked; read out with the disabled button. */
  publishHint?: string
  pending: boolean
  onSave: (status: Status) => void
}

/**
 * Draft/Published control. The two buttons save with the status they name, so
 * nothing changes on the site until one is pressed. A Published item keeps its
 * "Simpan Perubahan" button (saving it changes the live site at once, spec 5.2).
 */
export function StatusToggle({ saved, labels, canPublish, publishHint, pending, onSave }: Props) {
  const hintId = useId()
  const published = saved === 'published'
  const blocked = !canPublish
  return (
    <div role="group" aria-label="Status" className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-muted-foreground">
        Status saat ini:{' '}
        <Badge variant={published ? 'success' : 'neutral'}>{saved === null ? labels.draft : published ? labels.published : labels.draft}</Badge>
        {saved === null && <span className="ml-1">(belum disimpan)</span>}
      </span>
      {published ? (
        <>
          <Button type="button" disabled={pending || blocked} aria-describedby={blocked && publishHint ? hintId : undefined} onClick={() => onSave('published')}>
            {labels.saveChanges}
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onSave('draft')}>
            {labels.unpublish}
          </Button>
        </>
      ) : (
        <>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onSave('draft')}>
            {labels.saveDraft}
          </Button>
          <Button type="button" disabled={pending || blocked} aria-describedby={blocked && publishHint ? hintId : undefined} onClick={() => onSave('published')}>
            {labels.publish}
          </Button>
        </>
      )}
      {blocked && publishHint && (
        <p id={hintId} className="basis-full text-sm text-muted-foreground">
          {publishHint}
        </p>
      )}
    </div>
  )
}
