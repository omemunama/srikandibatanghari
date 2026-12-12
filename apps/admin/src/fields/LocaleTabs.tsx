import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { Locale } from '@sbi/shared'
import { cn } from '@/lib/utils'

type Props = {
  active: Locale
  onActiveChange: (locale: Locale) => void
  /** True for a locale that has at least one field with an error (shows a dot on its tab). */
  errors: Record<Locale, boolean>
  children: (locale: Locale) => ReactNode
}

const TABS: { locale: Locale; label: string; marker: string }[] = [
  { locale: 'id', label: 'Indonesia', marker: 'Wajib' },
  { locale: 'en', label: 'English', marker: 'Opsional' },
]

/**
 * ID | EN tabs for translated fields (spec 4.4). Both panels stay mounted
 * (hidden, not removed) so a field keeps its value and its error while the
 * other tab is in front.
 */
export function LocaleTabs({ active, onActiveChange, errors, children }: Props) {
  const base = useId()
  const refs = useRef<Record<Locale, HTMLButtonElement | null>>({ id: null, en: null })

  function onKeyDown(event: KeyboardEvent) {
    const index = TABS.findIndex((t) => t.locale === active)
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = TABS.length - 1
    else return
    event.preventDefault()
    const target = TABS[next]!.locale
    onActiveChange(target)
    refs.current[target]?.focus()
  }

  return (
    <div>
      <div role="tablist" aria-label="Bahasa isian" className="flex gap-1 border-b border-border" onKeyDown={onKeyDown}>
        {TABS.map(({ locale, label, marker }) => {
          const selected = locale === active
          return (
            <button
              key={locale}
              ref={(el) => {
                refs.current[locale] = el
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${locale}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${locale}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onActiveChange(locale)}
              className={cn(
                'flex items-center gap-2 rounded-t-md border border-b-0 px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                selected ? 'border-border bg-card font-medium' : 'border-transparent text-muted-foreground hover:bg-muted',
              )}
            >
              {label}
              <span className={cn('rounded px-1.5 text-xs', locale === 'id' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>{marker}</span>
              {errors[locale] && (
                <span role="img" aria-label="Ada isian yang salah" className="inline-block size-2 rounded-full bg-destructive" />
              )}
            </button>
          )
        })}
      </div>
      {TABS.map(({ locale, label }) => (
        <div
          key={locale}
          role="tabpanel"
          id={`${base}-panel-${locale}`}
          aria-labelledby={`${base}-tab-${locale}`}
          hidden={locale !== active}
          className="space-y-4 rounded-b-md border border-t-0 border-border bg-card p-4"
        >
          {locale === 'en' && (
            <p className="text-sm text-muted-foreground">
              Opsional. Kosongkan untuk memakai teks Bahasa Indonesia di halaman English.
            </p>
          )}
          {children(locale)}
          <span className="sr-only">Akhir isian {label}</span>
        </div>
      ))}
    </div>
  )
}
