import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { AppRoutes } from './App'
import { createQueryClient } from './lib/queryClient'

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

type Handler = (init?: RequestInit) => Response | Promise<Response>

/** Replaces global fetch with a table keyed by "METHOD /path"; unknown calls fail the test loudly. */
export function mockApi(handlers: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    const handler = handlers[key]
    if (!handler) throw new Error(`unexpected request: ${key}`)
    return handler(init)
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export const me = () => jsonResponse({ email: 'admin@example.com' })
export const unauthorized = () => jsonResponse({ error: { code: 'unauthorized' } }, 401)

export function renderWithProviders(ui: ReactElement, path = '/') {
  const client = createQueryClient()
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}

export function renderApp(path = '/') {
  return renderWithProviders(<AppRoutes />, path)
}
