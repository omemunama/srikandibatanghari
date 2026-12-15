import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react'
import { Controller, useForm, type Resolver } from 'react-hook-form'
import { isValidEmail, mailtoUrl, singletonSchemas, socialPlatforms, toWhatsAppDigits, whatsappUrl, type Locale, type SingletonKind } from '@sbi/shared'
import { apiFetch, ApiError } from '@/api/client'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { FieldShell } from '@/fields/FieldShell'
import { LegalDocsField } from '@/fields/LegalDocsField'
import { LocaleTabs } from '@/fields/LocaleTabs'
import { MediaPicker, useMediaUploading } from '@/fields/MediaPicker'
import { describeError, fieldMessage } from '@/lib/errors'
import { flatten, getIn, indonesianResolver, localeOfPath, type FlatError } from '@/lib/formErrors'
import { useFormDraft } from '@/lib/useFormDraft'
import { singletonKey } from './queries'
import {
  LIVE_NOTICE,
  LOCALES,
  SOCIAL_LABELS,
  buildSingletonPayload,
  sentLegalDocIndexes,
  singletonConfigs,
  singletonScalars,
  singletonTranslated,
  toSingletonFormValues,
  type SingletonFieldDef,
  type SingletonFormValues,
  type SingletonItem,
} from './singletons'

// Tiptap is large and only the About body needs it: load it when such a field is shown.
const RichTextField = lazy(() => import('@/fields/RichTextField').then((m) => ({ default: m.RichTextField })))

type Props = {
  kind: SingletonKind
  /** The saved record. Mount only after a fresh copy has loaded: the form seeds its state once. */
  item: SingletonItem
}

const INVALID_PHONE = 'Nomor tidak valid'
const SAVED_NOTICE = 'Tersimpan. Perubahan sudah tampil di situs.'

const link = 'text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function resolverFor(kind: SingletonKind): Resolver<SingletonFormValues> {
  const required = new Set(singletonConfigs[kind].fields.filter((f) => f.required === 'always').map((f) => f.name))
  // The schema's WhatsApp message is long; the field shows its example next to the input already.
  return indonesianResolver<SingletonFormValues>(singletonSchemas[kind], { required, messages: { whatsapp: INVALID_PHONE } })
}

/** Names the form renders. A server error for any other key goes to the summary. */
function knownPaths(kind: SingletonKind): Set<string> {
  const paths = new Set<string>()
  for (const f of singletonScalars(kind)) {
    if (f.type === 'social') for (const p of socialPlatforms) paths.add(`${f.name}.${p}`)
    else paths.add(f.name)
  }
  for (const f of singletonTranslated(kind)) for (const l of LOCALES) paths.add(`translations.${l}.${f.name}`)
  return paths
}

const serverMessage = (path: string, message: string): string => (path === 'whatsapp' ? INVALID_PHONE : fieldMessage(message))

function formatSaved(updatedAt: number | null): string {
  if (updatedAt === null) return 'Belum pernah disimpan.'
  return `Terakhir disimpan: ${new Date(updatedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}.`
}

export function SingletonForm({ kind, item }: Props) {
  const config = singletonConfigs[kind]
  const queryClient = useQueryClient()
  const formId = useId()

  const serverValues = toSingletonFormValues(kind, item)
  const serverJson = JSON.stringify(serverValues)
  const [draft, setDraft, clearDraft] = useFormDraft<SingletonFormValues>(`singleton:${kind}`, serverValues)
  const [restored, setRestored] = useState(() => JSON.stringify(draft) !== serverJson)

  const form = useForm<SingletonFormValues>({ defaultValues: draft, resolver: resolverFor(kind), mode: 'onTouched' })
  const { register, control, formState, watch, getValues, setError, reset } = form

  const [activeLocale, setActiveLocale] = useState<Locale>('id')
  const [notice, setNotice] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [looseErrors, setLooseErrors] = useState<string[]>([])
  const known = useRef(knownPaths(kind)).current

  // Persist every edit so it survives a session expiry (Task 12); programmatic resets are not edits.
  useEffect(() => {
    const subscription = watch((values, info) => {
      if (info.name) setDraft(values as SingletonFormValues)
    })
    return () => subscription.unsubscribe()
  }, [watch, setDraft])

  const values = watch()
  const dirty = JSON.stringify(values) !== serverJson
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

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
    if (locale) {
      const def = config.fields.find((f) => f.name === path.replace(/^translations\.(id|en)\./, ''))
      return def ? (locale === 'en' ? `${def.label} (English)` : def.label) : 'Formulir'
    }
    const social = path.match(/^socialLinks\.(\w+)$/)
    if (social) return SOCIAL_LABELS[social[1] as keyof typeof SOCIAL_LABELS] ?? 'Media sosial'
    const row = path.match(/^legalDocs\.(\d+)\.(name|number)$/)
    if (row) return `Dokumen ${Number(row[1]) + 1} (${row[2] === 'name' ? 'nama' : 'nomor'})`
    return config.fields.find((f) => f.name === path)?.label ?? 'Formulir'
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

  const uploading = useMediaUploading()
  const submitting = useRef(false)
  const save = useMutation({
    mutationFn: async () => {
      const body = JSON.stringify(buildSingletonPayload(kind, getValues()))
      return apiFetch<{ item: SingletonItem }>(`/api/admin/${kind}`, { method: 'PUT', body })
    },
    onMutate: () => {
      setNotice(null)
      setSubmitError(null)
      setLooseErrors([])
    },
    onSuccess: ({ item: saved }) => {
      queryClient.setQueryData(singletonKey(kind), saved)
      clearDraft()
      reset(toSingletonFormValues(kind, saved))
      setRestored(false)
      setNotice(SAVED_NOTICE)
    },
    onSettled: () => {
      submitting.current = false
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 422 && err.fields) {
        // The server counts the rows it was sent; blank rows were left out, so map its row numbers back.
        const sent = sentLegalDocIndexes(getValues().legalDocs)
        const loose: string[] = []
        let first: string | null = null
        for (const [rawPath, message] of Object.entries(err.fields)) {
          let path = rawPath
          const row = rawPath.match(/^legalDocs\.(\d+)\.(name|number)$/)
          if (row) path = `legalDocs.${sent[Number(row[1])] ?? row[1]}.${row[2]}`
          if (known.has(path) || /^legalDocs(\.\d+\.(name|number))?$/.test(path)) {
            setError(path as never, { type: 'server', message: serverMessage(path, message) })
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

  function submit() {
    // A ref, set synchronously: key-repeat Enter or a double click can call this again before
    // React renders `save.isPending`, and each call would otherwise send a duplicate save.
    if (submitting.current || uploading) return
    submitting.current = true
    form
      .handleSubmit(
        () => save.mutate(),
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

  /** Drop the restored draft: back to the saved record, and forget the stored copy. */
  function discardDraft() {
    clearDraft()
    reset(serverValues)
    setLooseErrors([])
    setSubmitError(null)
    setRestored(false)
  }

  // ---------------------------------------------------------------- controls

  function control_(def: SingletonFieldDef, path: string, locale?: Locale) {
    const id = idFor(path)
    const label = locale === 'en' ? `${def.label} (English)` : def.label
    const required = locale === 'en' ? undefined : def.required
    const common = { id, label, required, hint: def.hint, error: errorAt(path) }

    switch (def.type) {
      case 'rich':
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

      case 'media':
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
                    fit={kind === 'settings' && path === 'logoMediaId' ? 'contain' : 'cover'}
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

      case 'legalDocs':
        return (
          <FieldShell key={path} {...common} error={undefined} labelKind="group">
            {(a, labelId) => (
              <LegalDocsField
                id={a.id}
                labelledBy={labelId}
                describedBy={a['aria-describedby']}
                control={control as never}
                register={register as never}
                name="legalDocs"
              />
            )}
          </FieldShell>
        )

      case 'social':
        return (
          <fieldset key={path} className="space-y-3">
            <legend className="text-sm font-medium">{def.label}</legend>
            {def.hint && <p className="text-xs text-muted-foreground">{def.hint}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {socialPlatforms.map((platform) => {
                const socialPath = `${def.name}.${platform}`
                return (
                  <FieldShell key={platform} id={idFor(socialPath)} label={SOCIAL_LABELS[platform]} error={errorAt(socialPath)}>
                    {(a) => (
                      <Input {...a} type="url" inputMode="url" autoComplete="off" placeholder={`https://${platform === 'x' ? 'x.com' : `${platform}.com`}/…`} {...register(socialPath as never)} />
                    )}
                  </FieldShell>
                )
              })}
            </div>
          </fieldset>
        )

      case 'whatsapp': {
        const raw = String(values[def.name] ?? '').trim()
        const digits = toWhatsAppDigits(raw)
        const url = digits ? whatsappUrl(digits, '') : ''
        const preview =
          raw === '' ? null : url ? (
            <p className="flex flex-wrap items-center gap-x-2">
              <span>Tautan WhatsApp:</span>
              <code className="break-all rounded bg-muted px-1.5 py-0.5 text-xs">{url}</code>
              <a href={url} target="_blank" rel="noopener noreferrer" className={link}>
                Uji tautan
              </a>
            </p>
          ) : (
            <p className="text-muted-foreground">Tautan WhatsApp dibuat setelah nomor valid.</p>
          )
        return (
          <FieldShell key={path} {...common} announce preview={preview}>
            {(a) => <Input {...a} type="tel" inputMode="tel" autoComplete="off" placeholder={def.placeholder} {...register(path as never)} />}
          </FieldShell>
        )
      }

      case 'email': {
        const raw = String(values[def.name] ?? '').trim()
        const href = mailtoUrl(raw)
        const preview = href ? (
          <p className="flex flex-wrap items-center gap-x-2">
            <span>Tautan email:</span>
            <code className="break-all rounded bg-muted px-1.5 py-0.5 text-xs">{href}</code>
          </p>
        ) : raw !== '' && !isValidEmail(raw) ? (
          <p className="text-muted-foreground">Tautan email dibuat setelah alamat valid.</p>
        ) : null
        return (
          <FieldShell key={path} {...common} announce preview={preview}>
            {(a) => <Input {...a} type="email" inputMode="email" autoComplete="off" placeholder={def.placeholder} {...register(path as never)} />}
          </FieldShell>
        )
      }

      case 'textarea':
        return (
          <FieldShell key={path} {...common}>
            {(a) => <Textarea {...a} rows={4} {...register(path as never)} />}
          </FieldShell>
        )

      case 'number':
        return (
          <FieldShell key={path} {...common}>
            {(a) => (
              <Input
                {...a}
                type="number"
                inputMode="numeric"
                min={1800}
                step={1}
                placeholder={def.placeholder}
                {...register(path as never, { setValueAs: (v) => (v === '' || v === null || v === undefined ? null : Number(v)) })}
              />
            )}
          </FieldShell>
        )

      default:
        return (
          <FieldShell key={path} {...common}>
            {(a) => <Input {...a} type="text" autoComplete="off" placeholder={def.placeholder} {...register(path as never)} />}
          </FieldShell>
        )
    }
  }

  const scalars = singletonScalars(kind)
  const sections = [...new Set(scalars.map((f) => f.section))]
  const translated = singletonTranslated(kind)
  const summary: FlatError[] = [...flat, ...looseErrors.map((message) => ({ path: '', message }))]
  const hintId = `${formId}-live`

  return (
    <form
      inert={save.isPending}
      aria-busy={save.isPending}
      noValidate
      aria-labelledby={`${formId}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className="space-y-6"
    >
      <div className="space-y-2">
        <h1 id={`${formId}-title`} className="text-2xl font-semibold">
          {config.label}
        </h1>
        <p className="text-sm text-muted-foreground">{config.intro}</p>
        <p className="text-sm font-medium text-foreground">{LIVE_NOTICE}</p>
        <p className="text-xs text-muted-foreground">{formatSaved(item.updatedAt)}</p>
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
              Formulir ini berisi perubahan yang belum disimpan dari sesi sebelumnya (dipulihkan). Periksa dulu sebelum menyimpan; menyimpan langsung mengubah situs.
            </span>
            <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={discardDraft}>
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

      {sections.map((section) => (
        <section key={section} aria-labelledby={`${formId}-section-${section}`} className="space-y-4 rounded-md border border-border bg-card p-4">
          <h2 id={`${formId}-section-${section}`} className="text-lg font-semibold">
            {section}
          </h2>
          {scalars.filter((f) => f.section === section).map((f) => control_(f, f.name))}
        </section>
      ))}

      {translated.length > 0 && (
        <section aria-labelledby={`${formId}-section-teks`} className="space-y-3">
          <h2 id={`${formId}-section-teks`} className="text-lg font-semibold">
            Teks dua bahasa
          </h2>
          <LocaleTabs active={activeLocale} onActiveChange={setActiveLocale} errors={errorLocales}>
            {(locale) => translated.map((f) => control_(f, `translations.${locale}.${f.name}`, locale))}
          </LocaleTabs>
        </section>
      )}

      <div className="sticky bottom-0 -mx-6 flex flex-wrap items-center gap-3 border-t border-border bg-background/95 px-6 py-3 backdrop-blur">
        <Button type="submit" disabled={save.isPending || uploading} aria-describedby={hintId}>
          Simpan Perubahan
        </Button>
        <p id={hintId} className="text-sm text-muted-foreground">
          {save.isPending ? 'Menyimpan…' : 'Perubahan langsung tampil di situs.'}
        </p>
      </div>
    </form>
  )
}
