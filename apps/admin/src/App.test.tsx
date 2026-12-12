import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { me, mockApi, renderApp, unauthorized } from './test-utils'

afterEach(() => vi.unstubAllGlobals())

describe('App routing', () => {
  it('redirects to login when /api/auth/me returns 401', async () => {
    mockApi({ 'GET /api/auth/me': unauthorized })
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Menu utama' })).not.toBeInTheDocument()
  })

  it('sends a deep link to login when there is no session', async () => {
    mockApi({ 'GET /api/auth/me': unauthorized })
    renderApp('/layanan')
    expect(await screen.findByRole('link', { name: 'Masuk dengan Google' })).toBeInTheDocument()
  })

  it('renders a deep link inside the shell when logged in', async () => {
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/layanan')
    expect(await screen.findByRole('heading', { level: 1, name: 'Layanan' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Layanan' })).toHaveAttribute('aria-current', 'page')
  })

  it('lands on the first menu from the root path', async () => {
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Pengaturan Perusahaan' })).toBeInTheDocument()
  })

  it('moves a logged-in user away from the login page', async () => {
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/login')
    expect(await screen.findByRole('heading', { level: 1, name: 'Pengaturan Perusahaan' })).toBeInTheDocument()
  })

  it('shows a retry option when the session check itself fails', async () => {
    mockApi({ 'GET /api/auth/me': () => new Response('boom', { status: 500 }) })
    renderApp('/')
    expect(await screen.findByRole('button', { name: 'Coba lagi' })).toBeInTheDocument()
  })

  it('shows not-found inside the shell for unknown paths', async () => {
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/tidak-ada')
    expect(await screen.findByText('Halaman tidak ditemukan')).toBeInTheDocument()
  })
})
