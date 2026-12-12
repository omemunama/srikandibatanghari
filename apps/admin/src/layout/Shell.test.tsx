import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFormDraft } from '../lib/useFormDraft'
import { jsonResponse, me, mockApi, renderApp, renderWithProviders, unauthorized } from '../test-utils'
import { menuItems } from './menu'
import { RequireSession } from './RequireSession'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Shell', () => {
  it('sidebar shows the eight menus in Indonesian', async () => {
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/layanan')
    const nav = await screen.findByRole('navigation', { name: 'Menu utama' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(labels).toEqual([
      'Pengaturan Perusahaan',
      'Layanan',
      'Armada',
      'Area Layanan',
      'Industri yang Dilayani',
      'Klien',
      'Galeri',
      'Halaman Tentang Kami',
    ])
  })

  it('links every menu to a distinct dot-free route under /admin', async () => {
    const paths = menuItems.map((m) => m.path)
    expect(new Set(paths).size).toBe(8)
    for (const p of paths) expect(p).toMatch(/^[a-z-]+$/)
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/layanan')
    const nav = await screen.findByRole('navigation', { name: 'Menu utama' })
    expect(within(nav).getByRole('link', { name: 'Armada' })).toHaveAttribute('href', '/armada')
  })

  it('has main and navigation landmarks and shows the admin email', async () => {
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/layanan')
    expect(await screen.findByRole('main')).toBeInTheDocument()
    expect(screen.getByText('admin@example.com')).toBeInTheDocument()
  })

  it('shows the session-expired banner with a login link when a request gets 401', async () => {
    vi.stubEnv('BASE_URL', '/admin/')
    mockApi({ 'GET /api/auth/me': me })
    renderApp('/layanan')
    await screen.findByRole('main')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new Event('session-expired'))
    })
    const banner = await screen.findByRole('alert')
    expect(banner).toHaveTextContent('Sesi berakhir, masuk lagi')
    expect(within(banner).getByRole('link')).toHaveAttribute('href', '/admin/login')
    // The page the admin was editing stays mounted.
    expect(screen.getByRole('main')).toBeInTheDocument()
  })

  it('restores form drafts after the session expired and the same admin logged in again', async () => {
    function Editor() {
      const [value, setValue] = useFormDraft('editor', '')
      return <input aria-label="Judul" value={value} onChange={(e) => setValue(e.target.value)} />
    }
    function renderEditor() {
      return renderWithProviders(
        <Routes>
          <Route element={<RequireSession />}>
            <Route path="layanan" element={<Editor />} />
          </Route>
        </Routes>,
        '/layanan',
      )
    }
    mockApi({ 'GET /api/auth/me': me })
    const first = renderEditor()
    await userEvent.type(await screen.findByLabelText('Judul'), 'Draf saya')

    act(() => {
      window.dispatchEvent(new Event('session-expired'))
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('Sesi berakhir, masuk lagi')
    expect(screen.getByLabelText('Judul')).toHaveValue('Draf saya')
    first.unmount()

    // Full page navigation through Google login: fresh mount and a fresh /me for the same admin.
    renderEditor()
    expect(await screen.findByLabelText('Judul')).toHaveValue('Draf saya')
  })

  it('logout calls the endpoint, clears the query cache and drafts, and returns to login', async () => {
    let loggedOut = false
    const fetchMock = mockApi({
      'GET /api/auth/me': () => (loggedOut ? unauthorized() : me()),
      'POST /api/auth/logout': () => {
        loggedOut = true
        return new Response(null, { status: 204 })
      },
    })
    window.sessionStorage.setItem('sbi-draft:services:new', JSON.stringify('rahasia'))
    const { client } = renderApp('/layanan')
    client.setQueryData(['content', 'services'], [{ id: 1 }])
    await userEvent.click(await screen.findByRole('button', { name: 'Keluar' }))

    expect(await screen.findByRole('link', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST', credentials: 'same-origin' }))
    expect(client.getQueryData(['content', 'services'])).toBeUndefined()
    expect(window.sessionStorage.getItem('sbi-draft:services:new')).toBeNull()
  })

  it('stays on the page and reports an error when logout fails', async () => {
    mockApi({
      'GET /api/auth/me': me,
      'POST /api/auth/logout': () => jsonResponse({ error: { code: 'internal' } }, 500),
    })
    window.sessionStorage.setItem('sbi-draft:x', JSON.stringify('keep'))
    renderApp('/layanan')
    await userEvent.click(await screen.findByRole('button', { name: 'Keluar' }))
    expect(await screen.findByText('Gagal keluar. Coba lagi.')).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    await waitFor(() => expect(window.sessionStorage.getItem('sbi-draft:x')).not.toBeNull())
  })
})
