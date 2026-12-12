import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type ControlProps = {
  id: string
  'aria-invalid'?: true
  'aria-describedby'?: string
  'aria-required'?: true
}

type Props = {
  /** Id of the control (or of its group). Error and hint ids derive from it. */
  id: string
  label: string
  /** 'native' ties a <label> to the control; 'group' names a custom widget through aria-labelledby. */
  labelKind?: 'native' | 'group'
  required?: 'id' | 'always'
  hint?: string
  error?: string
  /** Live result shown under the control (e.g. the link a phone number produces); read out with the field. */
  preview?: ReactNode
  /** Announce the error as soon as it appears (role="alert"), not only when the field is focused. */
  announce?: boolean
  children: (props: ControlProps, labelId: string) => ReactNode
}

/** Label, help text and error message around one control, wired with aria-describedby. */
export function FieldShell({ id, label, labelKind = 'native', required, hint, error, preview, announce, children }: Props) {
  const labelId = `${id}-label`
  const hintId = hint ? `${id}-hint` : undefined
  const previewId = preview ? `${id}-preview` : undefined
  const errorId = error ? `${id}-error` : undefined
  const requiredId = required ? `${id}-required` : undefined
  const describedBy = [hintId, previewId, requiredId, errorId].filter(Boolean).join(' ') || undefined
  const labelClass = cn('text-sm font-medium', required && "after:ml-0.5 after:text-destructive after:content-['*']")

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        {labelKind === 'native' ? (
          <label id={labelId} htmlFor={id} className={labelClass}>
            {label}
          </label>
        ) : (
          <span id={labelId} className={labelClass}>
            {label}
          </span>
        )}
        {required && (
          <span id={requiredId} className="text-xs text-muted-foreground">
            {required === 'id' ? 'wajib diisi untuk menerbitkan' : 'wajib diisi'}
          </span>
        )}
      </div>
      {children(
        {
          id,
          ...(error ? { 'aria-invalid': true as const } : {}),
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
          ...(required ? { 'aria-required': true as const } : {}),
        },
        labelId,
      )}
      {preview && (
        <div id={previewId} className="text-sm">
          {preview}
        </div>
      )}
      {hint && (
        <p id={hintId} className="whitespace-pre-line text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role={announce ? 'alert' : undefined} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
