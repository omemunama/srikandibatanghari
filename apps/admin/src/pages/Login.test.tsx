import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi, renderApp, unauthorized } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

describe('Login page', () => {
  it('shows only a Google login link that does a full navigation to the OAuth start path', async () => {
    mockApi({ 'GET /api/auth/me': unauthorized })
    renderApp('/login')
    const link = await screen.findByRole('link', { name: 'Masuk dengan Google' })
    expect(link).toHaveAttribute('href', '/api/auth/google')
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a neutral Indonesian message for a known error code', async () => {
    mockApi({ 'GET /api/auth/me': unauthorized })
    renderApp('/login?error=forbidden')
    expect(await screen.findByRole('alert')).toHaveTextContent('Akun Google ini tidak memiliki akses admin.')
  })

  it('shows a generic message for an unknown error value and never renders it', async () => {
    mockApi({ 'GET /api/auth/me': unauthorized })
    const payload = '<img src=x onerror=alert(1)>'
    const { container } = renderApp(`/login?error=${encodeURIComponent(payload)}`)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Gagal masuk. Silakan coba lagi.')
    expect(container.innerHTML).not.toContain('onerror')
    expect(container.querySelector('img')).toBeNull()
  })

  it('does not treat prototype property names as known codes', async () => {
    mockApi({ 'GET /api/auth/me': unauthorized })
    renderApp('/login?error=constructor')
    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal masuk. Silakan coba lagi.')
  })
})
