import { useQuery } from '@tanstack/react-query'
import type { SingletonKind } from '@sbi/shared'
import { apiFetch } from '@/api/client'
import type { SingletonItem } from './singletons'

export const singletonKey = (kind: SingletonKind) => ['admin', kind] as const

/**
 * The one record of a singleton. A save replaces the whole record and the last write wins,
 * so the form must never be seeded from an old cached copy: always ask the server on mount.
 */
export function useSingleton(kind: SingletonKind) {
  return useQuery({
    queryKey: singletonKey(kind),
    queryFn: async () => (await apiFetch<{ item: SingletonItem }>(`/api/admin/${kind}`)).item,
    refetchOnMount: 'always',
    staleTime: 0,
  })
}
