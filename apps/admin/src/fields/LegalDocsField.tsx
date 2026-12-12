import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useFormState, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { MAX_LEGAL_DOCS } from '@sbi/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Row = { name: string; number: string }
type Values = Record<string, Row[]>

type Props = {
  /** Base id of the field: row inputs and messages derive their ids from it. */
  id: string
  /** Id of the element that names this field. */
  labelledBy: string
  control: Control<Values>
  register: UseFormRegister<Values>
  /** Name of the array in the form. */
  name: string
  describedBy?: string
}

type RowErrors = { name?: { message?: string }; number?: { message?: string } }

/**
 * Rows of {name, number} (legal documents such as NIB or NPWP), kept in a React Hook Form field array.
 * Rows are keyed by the id the array generates, never by position, so removing a middle row keeps
 * each row's typed text with that row. At most MAX_LEGAL_DOCS rows (the same cap the server enforces).
 * A number needs a name; a row left blank is dropped when the form is submitted.
 */
export function LegalDocsField({ id, labelledBy, control, register, name, describedBy }: Props) {
  const { fields, append, remove } = useFieldArray({ control, name })
  const { errors } = useFormState({ control, name })
  const addRef = useRef<HTMLButtonElement>(null)
  // Where focus should go after a row was removed (set by the click, used once the row is gone).
  const [focusRow, setFocusRow] = useState<number | null>(null)

  const full = fields.length >= MAX_LEGAL_DOCS
  const noteId = `${id}-note`
  const arrayError = (errors as FieldErrors<Values>)[name] as { message?: string; root?: { message?: string } } | undefined
  const listError = arrayError?.root?.message ?? arrayError?.message
  const listErrorId = listError ? `${id}-error` : undefined

  useEffect(() => {
    if (focusRow === null) return
    const target = fields.length === 0 ? addRef.current : document.getElementById(`${id}-${Math.min(focusRow, fields.length - 1)}-name`)
    target?.focus()
    setFocusRow(null)
  }, [focusRow, fields.length, id])

  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={describedBy} className="space-y-3">
      {fields.length === 0 && <p className="text-sm text-muted-foreground">Belum ada dokumen.</p>}
      <ol className="space-y-3">
        {fields.map((field, index) => {
          const rowErrors = (arrayError as unknown as RowErrors[] | undefined)?.[index]
          const nameError = rowErrors?.name?.message
          const numberError = rowErrors?.number?.message
          const label = index + 1
          const nameId = `${id}-${index}-name`
          const numberId = `${id}-${index}-number`
          return (
            <li key={field.id}>
              <div role="group" aria-label={`Dokumen ${label}`} className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
                <div className="space-y-1">
                  <label htmlFor={nameId} className="text-sm font-medium">
                    Nama <span className="sr-only">dokumen {label}</span>
                  </label>
                  <Input
                    id={nameId}
                    type="text"
                    autoComplete="off"
                    placeholder="NIB"
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? `${nameId}-error` : undefined}
                    {...register(`${name}.${index}.name`)}
                  />
                  {nameError && (
                    <p id={`${nameId}-error`} className="text-sm text-destructive">
                      {nameError}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <label htmlFor={numberId} className="text-sm font-medium">
                    Nomor <span className="sr-only">dokumen {label}</span>
                  </label>
                  <Input
                    id={numberId}
                    type="text"
                    autoComplete="off"
                    aria-invalid={numberError ? true : undefined}
                    aria-describedby={numberError ? `${numberId}-error` : undefined}
                    {...register(`${name}.${index}.number`)}
                  />
                  {numberError && (
                    <p id={`${numberId}-error`} className="text-sm text-destructive">
                      {numberError}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="sm:mt-6"
                  aria-label={`Hapus dokumen ${label}`}
                  onClick={() => {
                    setFocusRow(index)
                    remove(index)
                  }}
                >
                  Hapus
                </Button>
              </div>
            </li>
          )
        })}
      </ol>
      {listError && (
        <p id={listErrorId} role="alert" className="text-sm text-destructive">
          {listError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          ref={addRef}
          type="button"
          variant="outline"
          size="sm"
          disabled={full}
          aria-describedby={full ? noteId : undefined}
          onClick={() => append({ name: '', number: '' })}
        >
          Tambah dokumen
        </Button>
        <p id={noteId} className="text-xs text-muted-foreground">
          {full ? `Maksimal ${MAX_LEGAL_DOCS} dokumen tercapai. Hapus satu baris untuk menambah yang baru.` : `${fields.length} dari maksimal ${MAX_LEGAL_DOCS} dokumen.`}
        </p>
      </div>
    </div>
  )
}
