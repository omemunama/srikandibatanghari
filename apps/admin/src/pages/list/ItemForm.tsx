import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react'
import { Controller, useForm, type FieldErrors, type Resolver } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { itemSchemas, type ListKind, type Locale, type Status } from '@sbi/shared'
import { apiFetch, ApiError } from '@/api/client'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/input'
import { FieldShell } from '@/fields/FieldShell'
import { LocaleTabs } from '@/fields/LocaleTabs'
import { MediaPicker } from '@/fields/MediaPicker'
import { StatusToggle } from '@/fields/StatusToggle'
import { describeError, fieldMessage } from '@/lib/errors'
import { useFormDraft } from '@/lib/useFormDraft'
import {
  LOCALES,
  buildPayload,
  emptyValues,
  hasTranslations,
  kindConfigs,
  kindMeta,
  previewUrl,
  publishFieldOf,
  scalarFields,
  slugify,
  toFormValues,
  translatableFields,
  type AdminItem,
  type FieldDef,
  type FormValues,
} from './kinds'
import { itemKey, listKey } from './queries'

// Tiptap is large and only the description fields need it: load it when such a field is shown.
const RichTextField = lazy(() => import('@/fields/RichTextField').then((m) => ({ default: m.RichTextField })))

type Props = {
  kind: ListKind
  /** The saved item when editing; leave out to create. Mount only after it has loaded and key by id. */
  item?: AdminItem
}

const TITLE_PATH = 'translations.id.title'

// ------------------------------------------------------------------ errors

type FlatError = { path: string; message: string }

/** Every leaf error of a react-hook-form error tree, as dotted paths. */
function flatten(errors: FieldErrors, prefix = ''): FlatError[] {
  const out: FlatError[] = []
  for (const [key, value] of Object.entries(errors)) {
    if (!value || key === 'ref') continue
    const path = prefix ? `${prefix}.${key}` : key
    const node = value as { message?: unknown; type?: unknown }
    if (typeof node.message === 'string' && typeof node.type === 'string') out.push({ path, message: node.message })
    else out.push(...flatten(value as FieldErrors, path))
  }
  return out
}

const getIn = (source: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], source)

const localeOfPath = (path: string): Locale | null => {
  const m = path.match(/^translations\.(id|en)\./)
  return m ? (m[1] as Locale) : null
}

/** Names the form renders. A server error for any other key goes to the summary. */
function knownPaths(kind: ListKind): Set<string> {
  const paths = new Set<string>()
  for (const f of scalarFields(kind)) paths.add(f.name)
  for (const f of translatableFields(kind)) for (const l of LOCALES) paths.add(`translations.${l}.${f.name}`)
  return paths
}

/** Zod's messages are Indonesian; the rest of zod's defaults are not. Empty required fields read "Wajib diisi". */
function resolverFor(kind: ListKind): Resolver<FormValues> {
  const base = zodResolver(itemSchemas[kind] as never) as unknown as Resolver<FormValues>
  const required = new Set(kindConfigs[kind].fields.filter((f) => f.required === 'always').map((f) => f.name))
  return async (values, context, options) => {
    const result = await base(values, context, options)
    if (!result.errors || Object.keys(result.errors).length === 0) return result
    const fix = (errors: FieldErrors, prefix = ''): FieldErrors => {
      const out: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(errors)) {
        const path = prefix ? `${prefix}.${key}` : key
        const node = value as { message?: unknown; type?: unknown } | undefined
        if (node && typeof node.message === 'string' && typeof node.type === 'string') {
          const raw = getIn(values, path)
          const empty = raw === '' || raw === null || raw === undefined
          out[key] = { ...node, message: empty && required.has(path) ? 'Wajib diisi' : fieldMessage(node.message) }
        } else if (node) {
          out[key] = fix(node as FieldErrors, path)
        }
      }
      return out as FieldErrors
    }
    return { ...result, errors: fix(result.errors) } as typeof result
  }
}

// ------------------------------------------------------------------ form

export function ItemForm({ kind, item }: Props) {
  const config = kindConfigs[kind]
  const meta = kindMeta[kind]
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const formId = useId()

  const serverValues = item ? toFormValues(kind, item) : emptyValues(kind)
  const serverJson = JSON.stringify(serverValues)
  const [draft, setDraft, clearDraft] = useFormDraft<FormValues>(`${kind}:${item ? item.id : 'new'}`, serverValues)
  const [restored, setRestored] = useState(() => JSON.stringify(draft) !== serverJson)

  const form = useForm<FormValues>({
    defaultValues: draft,
    resolver: resolverFor(kind),
    mode: 'onTouched',
  })
  const { register, control, formState, watch, setValue, getValues, setError, reset } = form

  const [activeLocale, setActiveLocale] = useState<Locale>('id')
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [looseErrors, setLooseErrors] = useState<string[]>([])
  const known = useRef(knownPaths(kind)).current

  // Persist every edit so it survives a session expiry (Task 12); programmatic resets are not edits.
  useEffect(() => {
    const subscription = watch((values, info) => {
      if (info.name) setDraft(values as FormValues)
    })
    return () => subscription.unsubscribe()
  }, [watch, setDraft])

  // Slug suggestion: only for a new item, and only until the admin edits the slug.
  const hasSlug = scalarFields(kind).some((f) => f.name === 'slug')
  const slugTouched = useRef(
    !!item || (typeof draft.slug === 'string' && draft.slug !== '' && draft.slug !== slugify(draft.translations?.id?.title ?? '')),
  )
  useEffect(() => {
    if (!hasSlug) return
    const subscription = watch((values, info) => {
      if (info.name === TITLE_PATH && !slugTouched.current) setValue('slug', slugify(values.translations?.id?.title ?? ''))
    })
    return () => subscription.unsubscribe()
  }, [hasSlug, watch, setValue])

  const values = watch()
  const dirty = JSON.stringify(values) !== serverJson
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const publishField = publishFieldOf(kind)
  const publishLabel = config.fields.find((f) => f.name === publishField)?.label
  const idRequiredValue = publishField ? String(values.translations?.id?.[publishField] ?? '').trim() : 'ok'
  const canPublish = idRequiredValue !== ''

  const idFor = (path: string) => `${formId}-${path.replaceAll('.', '-')}`
  const errorAt = (path: string): string | undefined => {
    const node = getIn(formState.errors, path) as { message?: unknown } | undefined
    return typeof node?.message === 'string' ? node.message : undefined
  }

  const flat = flatten(formState.errors)
  const errorLocales: Record<Locale, boolean> = {
    id: flat.some((e) => localeOfPath(e.path) === 'id'),
    en: flat.some((e) => localeOfPath(e.path) === 'en'),
  }
  const labelOf = (path: string): string => {
    const locale = localeOfPath(path)
    const name = path.replace(/^translations\.(id|en)\./, '')
    const def = config.fields.find((f) => f.name === name)
    return def ? (locale === 'en' ? `${def.label} (English)` : def.label) : 'Formulir'
  }

  function focusControl(path: string) {
    const locale = localeOfPath(path)
    if (locale) setActiveLocale(locale)
    // The panel is shown on the next render; focus then.
    setTimeout(() => {
      const el = document.getElementById(idFor(path))
      if (!el) return
      const target = el.matches('input, textarea, select, [contenteditable="true"]')
        ? el
        : el.querySelector<HTMLElement>('button, input:not([type="file"])')
      target?.focus()
    }, 0)
  }

  const submitting = useRef(false)
  const save = useMutation({
    mutationFn: async (status: Status) => {
      const payload = buildPayload(kind, { ...getValues(), status })
      const body = JSON.stringify(payload)
      return item
        ? apiFetch<{ item: AdminItem }>(`/api/admin/${kind}/${item.id}`, { method: 'PUT', body })
        : apiFetch<{ item: AdminItem }>(`/api/admin/${kind}`, { method: 'POST', body })
    },
    onMutate: () => {
      setNotice(null)
      setSubmitError(null)
      setLooseErrors([])
    },
    onSuccess: ({ item: saved }) => {
      queryClient.setQueryData(itemKey(kind, saved.id), saved)
      void queryClient.invalidateQueries({ queryKey: listKey(kind) })
      clearDraft()
      const text = saved.status === 'published' ? meta.statusLabels.publishedNotice : meta.statusLabels.draftNotice
      if (!item) {
        navigate(`/${config.path}/${saved.id}`, { replace: true, state: { notice: text } })
      } else {
        reset(toFormValues(kind, saved))
        setNotice(text)
      }
    },
    onSettled: () => {
      submitting.current = false
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 422 && err.fields) {
        const loose: string[] = []
        let first: string | null = null
        for (const [path, message] of Object.entries(err.fields)) {
          if (known.has(path)) {
            setError(path as never, { type: 'server', message: fieldMessage(message) })
            first ??= path
          } else {
            loose.push(fieldMessage(message))
          }
        }
        setLooseErrors(loose)
        if (first) focusControl(first)
        if (!first && loose.length === 0) setSubmitError(describeError(err, 'save'))
        return
      }
      setSubmitError(describeError(err, 'save'))
    },
  })

  function submit(status: Status) {
    // A ref, set synchronously: key-repeat Enter or a double click can call this again before
    // React renders `save.isPending`, and each call would otherwise POST a duplicate item.
    if (submitting.current) return
    submitting.current = true
    setValue('status', status)
    form
      .handleSubmit(
        () => save.mutate(status),
        (errors) => {
          submitting.current = false
          const [firstError] = flatten(errors)
          if (firstError) focusControl(firstError.path)
        },
      )()
      .catch(() => {
        submitting.current = false
      })
  }

  /** Drop the restored draft: back to the saved item (or the empty form), and forget the stored copy. */
  function discardDraft() {
    clearDraft()
    reset(serverValues)
    slugTouched.current = !!item
    setLooseErrors([])
    setSubmitError(null)
    setRestored(false)
  }

  // ---------------------------------------------------------------- controls

  function control_(def: FieldDef, path: string, locale?: Locale) {
    const id = idFor(path)
    const hint = meta.hints[def.name]
    const label = locale === 'en' ? `${def.label} (English)` : def.label
    const required = locale === 'en' ? undefined : def.required
    const common = { id, label, required, hint, error: errorAt(path) }

    if (def.type === 'rich') {
      return (
        <FieldShell key={path} {...common} labelKind="group">
          {(a, labelId) => (
            <Controller
              control={control}
              name={path as never}
              render={({ field }) => (
                <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Memuat editor…</p>}>
                  <RichTextField
                    id={a.id}
                    labelledBy={labelId}
                    value={(field.value as string | undefined) ?? ''}
                    onChange={field.onChange}
                    invalid={!!a['aria-invalid']}
                    describedBy={a['aria-describedby']}
                  />
                </Suspense>
              )}
            />
          )}
        </FieldShell>
      )
    }

    if (def.type === 'media') {
      return (
        <FieldShell key={path} {...common} labelKind="group">
          {(a, labelId) => (
            <Controller
              control={control}
              name={path as never}
              render={({ field }) => (
                <MediaPicker
                  id={a.id}
                  labelledBy={labelId}
                  value={(field.value as number | null | undefined) ?? null}
                  onChange={(next) => field.onChange(next)}
                  invalid={!!a['aria-invalid']}
                  describedBy={a['aria-describedby']}
                />
              )}
            />
          )}
        </FieldShell>
      )
    }

    return (
      <FieldShell key={path} {...common}>
        {(a) => {
          if (def.type === 'textarea') {
            return <Textarea {...a} rows={4} {...register(path as never)} />
          }
          if (def.type === 'select') {
            return (
              <Select {...a} {...register(path as never)}>
                <option value="">Pilih…</option>
                {meta.options[def.name]?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )
          }
          if (def.type === 'number') {
            return (
              <Input
                {...a}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                {...register(path as never, { setValueAs: (v) => (v === '' || v === null || v === undefined ? null : Number(v)) })}
              />
            )
          }
          const slug = def.name === 'slug'
          return (
            <Input
              {...a}
              type="text"
              placeholder={meta.placeholders[def.name]}
              autoComplete="off"
              {...register(path as never, {
                onChange: slug
                  ? (event) => {
                      // Typing a slug by hand stops the suggestions; emptying it brings them back.
                      slugTouched.current = event.target.value !== ''
                    }
                  : undefined,
              })}
            />
          )
        }}
      </FieldShell>
    )
  }

  const scalars = scalarFields(kind)
  const translated = translatableFields(kind)
  const saved = item?.status ?? null
  const summary: FlatError[] = [...flat, ...looseErrors.map((message) => ({ path: '', message }))]

  return (
    <form
      noValidate
      aria-labelledby={`${formId}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        // Enter in a field keeps the item's current status.
        submit(saved ?? 'draft')
      }}
      className="space-y-6"
    >
      <div className="space-y-2">
        <Link to={`/${config.path}`} className="text-sm text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          ← Kembali ke daftar
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id={`${formId}-title`} className="text-2xl font-semibold">
            {item ? `Ubah ${meta.singular}` : `Tambah ${meta.singular}`}
          </h1>
          {item && (
            <div className="flex items-center gap-3 text-sm">
              <a
                href={previewUrl(kind, item, 'id')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Pratinjau
              </a>
              {hasTranslations(kind) && (
                <a
                  href={previewUrl(kind, item, 'en')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Pratinjau English
                </a>
              )}
            </div>
          )}
        </div>
        {item && <p className="text-xs text-muted-foreground">Pratinjau menampilkan data yang sudah tersimpan, termasuk draf.</p>}
      </div>

      <div aria-live="polite">
        {notice && (
          <p role="status" className="rounded-md border border-primary/30 bg-primary/10 px-4 py-2 text-sm text-primary">
            {notice}
          </p>
        )}
        {restored && !notice && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-amber-300 bg-warning px-4 py-2 text-sm text-warning-foreground">
            <span>
              Formulir ini berisi perubahan yang belum disimpan dari sesi sebelumnya (dipulihkan). Periksa dulu sebelum menyimpan; menyimpan item yang sudah terbit langsung mengubah situs.
            </span>
            <Button type="button" variant="outline" size="sm" onClick={discardDraft}>
              Buang perubahan
            </Button>
          </div>
        )}
      </div>

      {(summary.length > 0 || submitError) && (
        <Alert variant="destructive" className="block">
          {submitError ? (
            <p>{submitError}</p>
          ) : (
            <>
              <p className="font-medium">Periksa kembali isian berikut ({summary.length}):</p>
              <ul className="mt-1 list-disc pl-5">
                {summary.map((e, i) => (
                  <li key={`${e.path}-${i}`}>
                    {e.path ? (
                      <button type="button" className="text-left underline" onClick={() => focusControl(e.path)}>
                        {labelOf(e.path)}: {e.message}
                      </button>
                    ) : (
                      e.message
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Alert>
      )}

      {scalars.length > 0 && <div className="space-y-4 rounded-md border border-border bg-card p-4">{scalars.map((f) => control_(f, f.name))}</div>}

      {translated.length > 0 && (
        <LocaleTabs active={activeLocale} onActiveChange={setActiveLocale} errors={errorLocales}>
          {(locale) => translated.map((f) => control_(f, `translations.${locale}.${f.name}`, locale))}
        </LocaleTabs>
      )}

      <div className="sticky bottom-0 -mx-6 border-t border-border bg-background/95 px-6 py-3 backdrop-blur">
        <StatusToggle
          saved={saved}
          labels={meta.statusLabels}
          canPublish={canPublish}
          publishHint={publishLabel ? `Isi ${publishLabel} dalam Bahasa Indonesia untuk dapat menerbitkan.` : undefined}
          pending={save.isPending}
          onSave={submit}
        />
      </div>
    </form>
  )
}
