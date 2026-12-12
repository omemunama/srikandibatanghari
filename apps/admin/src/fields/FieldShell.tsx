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
  children: (props: ControlProps, labelId: string) => ReactNode
}

/** Label, help text and error message around one control, wired with aria-describedby. */
export function FieldShell({ id, label, labelKind = 'native', required, hint, error, children }: Props) {
  const labelId = `${id}-label`
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const requiredId = required ? `${id}-required` : undefined
  const describedBy = [hintId, requiredId, errorId].filter(Boolean).join(' ') || undefined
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
      {hint && (
        <p id={hintId} className="whitespace-pre-line text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
