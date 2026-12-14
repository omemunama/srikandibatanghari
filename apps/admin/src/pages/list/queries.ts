import { useQuery } from '@tanstack/react-query'
import type { ListKind } from '@sbi/shared'
import { apiFetch } from '@/api/client'
import type { AdminItem } from './kinds'

export const listKey = (kind: ListKind) => ['admin', kind, 'list'] as const
export const itemKey = (kind: ListKind, id: number) => ['admin', kind, 'item', id] as const

export function useItems(kind: ListKind) {
  return useQuery({
    queryKey: listKey(kind),
    queryFn: async () => (await apiFetch<{ items: AdminItem[] }>(`/api/admin/${kind}`)).items,
  })
}

export function useItem(kind: ListKind, id: number) {
  return useQuery({
    queryKey: itemKey(kind, id),
    refetchOnMount: 'always',
    queryFn: async () => (await apiFetch<{ item: AdminItem }>(`/api/admin/${kind}/${id}`)).item,
  })
}
