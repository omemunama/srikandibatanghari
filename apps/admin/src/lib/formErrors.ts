import { zodResolver } from '@hookform/resolvers/zod'
import type { FieldErrors, Resolver } from 'react-hook-form'
import type { ZodType } from 'zod'
import type { Locale } from '@sbi/shared'
import { fieldMessage } from './errors'

/** One leaf of a react-hook-form error tree. */
export type FlatError = { path: string; message: string }

/** Every leaf error of a react-hook-form error tree, as dotted paths. */
export function flatten(errors: FieldErrors, prefix = ''): FlatError[] {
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

export const getIn = (source: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], source)

/** `id` or `en` for a path inside `translations.<locale>.`, else null. */
export const localeOfPath = (path: string): Locale | null => {
  const m = path.match(/^translations\.(id|en)\./)
  return m ? (m[1] as Locale) : null
}

type ResolverOptions = {
  /** Dotted paths of required fields: an empty value there reads "Wajib diisi". */
  required?: ReadonlySet<string>
  /** Fixed message per dotted path, replacing the schema's text (e.g. a shorter one for one field). */
  messages?: Readonly<Record<string, string>>
}

/**
 * A zod resolver whose messages are all Indonesian: the schema's own text is kept
 * (it is Indonesian), zod's English defaults become a generic message, an empty
 * required field reads "Wajib diisi", and `messages` can replace one field's text.
 */
export function indonesianResolver<T extends Record<string, unknown>>(schema: ZodType, options: ResolverOptions = {}): Resolver<T> {
  const base = zodResolver(schema as never) as unknown as Resolver<T>
  const { required = new Set<string>(), messages = {} } = options
  return async (values, context, resolverOptions) => {
    const result = await base(values, context, resolverOptions)
    if (!result.errors || Object.keys(result.errors).length === 0) return result
    const fix = (errors: FieldErrors, prefix = ''): FieldErrors => {
      const out: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(errors)) {
        const path = prefix ? `${prefix}.${key}` : key
        const node = value as { message?: unknown; type?: unknown } | undefined
        if (node && typeof node.message === 'string' && typeof node.type === 'string') {
          const raw = getIn(values, path)
          const empty = raw === '' || raw === null || raw === undefined
          out[key] = { ...node, message: messages[path] ?? (empty && required.has(path) ? 'Wajib diisi' : fieldMessage(node.message)) }
        } else if (node) {
          out[key] = fix(node as FieldErrors, path)
        }
      }
      return out as FieldErrors
    }
    return { ...result, errors: fix(result.errors) } as typeof result
  }
}
