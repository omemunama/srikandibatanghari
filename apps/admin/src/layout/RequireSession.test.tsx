import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router'
import { useFormDraft } from '../lib/useFormDraft'
import { jsonResponse, mockApi, renderWithProviders } from '../test-utils'
import { RequireSession } from './RequireSession'

afterEach(() => vi.unstubAllGlobals())

function Editor() {
  const [value] = useFormDraft('services:edit', 'KOSONG')
  return <output aria-label="Judul">{value}</output>
}

function renderGuarded() {
  return renderWithProviders(
    <Routes>
      <Route element={<RequireSession />}>
        <Route path="layanan" element={<Editor />} />
      </Route>
    </Routes>,
    '/layanan',
  )
}

function seedDraftOf(owner: string) {
  window.sessionStorage.setItem('sbi-draft-owner', owner)
  window.sessionStorage.setItem('sbi-draft:services:edit', JSON.stringify('draf milik A'))
}

describe('RequireSession draft ownership', () => {
  it('does not show the previous admin draft to a different admin on first render', async () => {
    seedDraftOf('a@example.com')
    mockApi({ 'GET /api/auth/me': () => jsonResponse({ email: 'b@example.com' }) })
    renderGuarded()
    expect(await screen.findByLabelText('Judul')).toHaveTextContent('KOSONG')
    expect(window.sessionStorage.getItem('sbi-draft:services:edit')).toBeNull()
    expect(window.sessionStorage.getItem('sbi-draft-owner')).toBe('b@example.com')
  })

  it('still restores the draft on first render for the same admin', async () => {
    seedDraftOf('a@example.com')
    mockApi({ 'GET /api/auth/me': () => jsonResponse({ email: 'a@example.com' }) })
    renderGuarded()
    expect(await screen.findByLabelText('Judul')).toHaveTextContent('draf milik A')
  })
})
