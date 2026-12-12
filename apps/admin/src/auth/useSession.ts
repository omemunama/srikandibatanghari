import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, SESSION_EXPIRED_EVENT, apiFetch } from '@/api/client'
import { claimDrafts, releaseDrafts } from '@/lib/useFormDraft'

export const SESSION_KEY = ['session'] as const

export type Session =
  | { status: 'loading' }
  | { status: 'authenticated'; email: string }
  | { status: 'unauthenticated' }
  | { status: 'error'; retry: () => void }

/** Who is logged in, from GET /api/auth/me. 401 means unauthenticated; other failures are 'error'. */
export function useSession(): Session {
  const query = useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      const me = await apiFetch<{ email: string }>('/api/auth/me')
      // Claim before the data reaches any component: a page mounted on a deep link reads its
      // draft during its first render, so wiping afterwards (e.g. in an effect) is too late.
      claimDrafts(me.email)
      return me
    },
    // A later 401 on any other call raises 'session-expired' instead; do not tear the shell
    // down under an admin who is mid-edit by re-checking on focus or interval.
    staleTime: Infinity,
    retry: false,
  })

  const email = query.data?.email

  if (query.isPending) return { status: 'loading' }
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 401) return { status: 'unauthenticated' }
    return { status: 'error', retry: () => void query.refetch() }
  }
  return email ? { status: 'authenticated', email } : { status: 'unauthenticated' }
}

/** True once any API call has answered 401 since this page loaded. */
export function useSessionExpired(): boolean {
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    const onExpired = () => setExpired(true)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])
  return expired
}

/**
 * Explicit logout: POST /api/auth/logout, then drop the query cache and all form drafts
 * (the next person on this browser must not see them) and go to the login screen.
 * A 401 means the session was already gone, which is the goal anyway.
 */
export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async () => {
      try {
        await apiFetch<void>('/api/auth/logout', { method: 'POST' })
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 401)) throw err
      }
    },
    onSuccess: () => {
      releaseDrafts()
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })
}
