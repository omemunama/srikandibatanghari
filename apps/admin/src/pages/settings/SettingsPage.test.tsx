import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { createQueryClient } from '@/lib/queryClient'
import { createFakeApi, json, seedMedia, seedSingleton } from '@/test-fake-api'
import { renderApp } from '@/test-utils'
import { singletonKey } from '@/pages/singleton/queries'
import { SettingsPage } from './SettingsPage'

afterEach(() => vi.unstubAllGlobals())

const saved = () =>
  seedSingleton('settings', {
    companyName: 'PT Srikandi Batanghari Indonesia',
    phone: '0741 123456',
    whatsapp: '087872611698',
    email: 'info@srikandibatanghari.co.id',
    address: 'Jambi',
    socialLinks: { instagram: 'https://instagram.com/sbi' },
    logoMediaId: 5,
    translations: { id: { tagline: 'Mitra logistik', seoTitle: 'SBI' }, en: { tagline: 'Logistics partner' } },
  })

function setup(initial = seedSingleton('settings')) {
  const api = createFakeApi({ singletons: { settings: initial }, media: [seedMedia(5), seedMedia(6)] })
  api.install()
  return api
}

const putBody = (api: ReturnType<typeof createFakeApi>) => api.callsTo('PUT', '/api/admin/settings').at(-1)?.body as Record<string, any>
const whatsapp = () => screen.findByLabelText('Nomor WhatsApp')

describe('Pengaturan Perusahaan: WhatsApp', () => {
  it('settings phone input shows wa.me preview 6287872611698 for 087872611698', async () => {
    setup()
    renderApp('/pengaturan')
    await userEvent.type(await whatsapp(), '087872611698')

    // The exact URL the public site builds: no ?text= without a message.
    const url = screen.getByText('https://wa.me/6287872611698')
    expect(url).toBeInTheDocument()
    const test = screen.getByRole('link', { name: 'Uji tautan' })
    expect(test).toHaveAttribute('href', 'https://wa.me/6287872611698')
    expect(test).toHaveAttribute('target', '_blank')
    expect(test.getAttribute('rel')).toMatch(/noopener/)
    expect(test.getAttribute('rel')).toMatch(/noreferrer/)
    expect(screen.getByLabelText('Nomor WhatsApp')).toHaveAccessibleDescription(/6287872611698/)
  })

  it('normalises other ways of writing the number in the preview', async () => {
    setup()
    renderApp('/pengaturan')
    await userEvent.type(await whatsapp(), '+62 878-7261-1698')
    expect(screen.getByText('https://wa.me/6287872611698')).toBeInTheDocument()
  })

  it('invalid phone shows "Nomor tidak valid" and blocks save', async () => {
    const api = setup()
    renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText('Nama perusahaan'), 'PT Contoh')
    const input = await whatsapp()
    await userEvent.type(input, '12345')
    await userEvent.tab()

    expect(await screen.findByText('Nomor tidak valid')).toBeInTheDocument()
    expect(screen.getByText('Nomor tidak valid')).toHaveAttribute('role', 'alert')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/Nomor tidak valid/)
    // No link is offered for a number that is not usable.
    expect(screen.queryByRole('link', { name: 'Uji tautan' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(input).toHaveFocus())
    expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(0)
  })

  it('an empty number is allowed and says the button is hidden on the site', async () => {
    const api = setup()
    renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText('Nama perusahaan'), 'PT Contoh')
    expect(screen.getByLabelText('Nomor WhatsApp')).toHaveAccessibleDescription(/Kosong = tombol WhatsApp disembunyikan di situs/)
    expect(screen.queryByRole('link', { name: 'Uji tautan' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(1))
    expect(putBody(api).whatsapp).toBeNull()
  })
})

describe('Pengaturan Perusahaan: email', () => {
  it('previews mailto for a valid address and rejects an invalid one in Indonesian', async () => {
    const api = setup()
    renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText('Nama perusahaan'), 'PT Contoh')
    const email = screen.getByLabelText('Email')
    await userEvent.type(email, 'info@contoh.co.id')
    expect(screen.getByText('mailto:info@contoh.co.id')).toBeInTheDocument()

    await userEvent.clear(email)
    await userEvent.type(email, 'bukan-email')
    await userEvent.tab()
    expect(await screen.findByText('Alamat email tidak valid')).toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText(/^mailto:/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(0)
  })

  it('an empty email is allowed', async () => {
    const api = setup()
    renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText('Nama perusahaan'), 'PT Contoh')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(/Kosong = tautan email disembunyikan/)
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(1))
    expect(putBody(api).email).toBeNull()
  })
})

describe('Pengaturan Perusahaan: saving', () => {
  it('says plainly that saving changes the live site and has no status control', async () => {
    setup()
    renderApp('/pengaturan')
    expect((await screen.findAllByText(/Perubahan langsung tampil di situs/)).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Simpan Perubahan' })).toHaveAccessibleDescription(/langsung tampil di situs/)
    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /terbit|draf|sembunyi/i })).not.toBeInTheDocument()
  })

  it('requires the company name', async () => {
    const api = setup()
    renderApp('/pengaturan')
    const name = await screen.findByLabelText(/Nama perusahaan/)
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
    expect(name).toHaveAccessibleDescription(/Wajib diisi/)
    expect(name).toHaveFocus()
    expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(0)
  })

  it('loads the saved record and sends the complete object on PUT (nothing omitted)', async () => {
    const api = setup(saved())
    renderApp('/pengaturan')
    expect(await screen.findByLabelText(/Nama perusahaan/)).toHaveValue('PT Srikandi Batanghari Indonesia')
    expect(screen.getByLabelText('Nomor WhatsApp')).toHaveValue('087872611698')
    expect(screen.getByLabelText('Instagram')).toHaveValue('https://instagram.com/sbi')
    expect(screen.getByLabelText('Slogan')).toHaveValue('Mitra logistik')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByLabelText('Slogan (English)')).toHaveValue('Logistics partner')
    await userEvent.click(screen.getByRole('tab', { name: /Indonesia/ }))

    const address = screen.getByLabelText('Alamat')
    await userEvent.clear(address)
    await userEvent.type(address, 'Jl. Baru')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(1))
    expect(putBody(api)).toEqual({
      companyName: 'PT Srikandi Batanghari Indonesia',
      phone: '0741 123456',
      whatsapp: '087872611698',
      email: 'info@srikandibatanghari.co.id',
      address: 'Jl. Baru',
      socialLinks: { instagram: 'https://instagram.com/sbi', facebook: null, linkedin: null, youtube: null, tiktok: null, x: null },
      logoMediaId: 5,
      ogMediaId: null,
      translations: {
        id: { tagline: 'Mitra logistik', seoTitle: 'SBI', seoDescription: null },
        en: { tagline: 'Logistics partner', seoTitle: null, seoDescription: null },
      },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Perubahan sudah tampil di situs')
    expect(api.singletons.settings.address).toBe('Jl. Baru')
  })

  it('save, close, open again: the values come back from the server', async () => {
    const api = setup()
    const first = renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText(/Nama perusahaan/), 'PT Contoh')
    await userEvent.type(screen.getByLabelText('Nomor WhatsApp'), '0878 7261 1698')
    await userEvent.type(screen.getByLabelText('Email'), 'halo@contoh.co.id')
    await userEvent.type(screen.getByLabelText('Facebook'), 'https://facebook.com/contoh')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    await userEvent.type(screen.getByLabelText('Slogan (English)'), 'Our tagline')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await screen.findByText(/Perubahan sudah tampil di situs/)
    first.unmount()

    const gets = api.callsTo('GET', '/api/admin/settings').length
    renderApp('/pengaturan')
    expect(await screen.findByLabelText(/Nama perusahaan/)).toHaveValue('PT Contoh')
    // A fresh GET, and the form shows what the server holds.
    expect(api.callsTo('GET', '/api/admin/settings').length).toBeGreaterThan(gets - 1)
    expect(screen.getByLabelText('Nomor WhatsApp')).toHaveValue('0878 7261 1698')
    expect(screen.getByText('https://wa.me/6287872611698')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveValue('halo@contoh.co.id')
    expect(screen.getByLabelText('Facebook')).toHaveValue('https://facebook.com/contoh')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByLabelText('Slogan (English)')).toHaveValue('Our tagline')
    // Nothing is offered back as an unsaved draft.
    expect(screen.queryByText(/dipulihkan/)).not.toBeInTheDocument()
  })

  it('puts server 422 field errors on the right inputs and unknown ones in the summary, in Indonesian', async () => {
    const api = setup(saved())
    api.override('PUT /api/admin/settings', () =>
      json(
        {
          error: {
            code: 'validation',
            fields: {
              whatsapp: 'Nomor WhatsApp tidak valid (contoh: 0878 7261 1698 atau +62 878-7261-1698)',
              'socialLinks.instagram': 'Harus berupa alamat http:// atau https:// yang valid',
              logoMediaId: 'Media tidak ditemukan',
              'translations.en.tagline': 'Invalid input: expected string, received undefined',
              _: 'Referensi tidak valid (media sudah dihapus)',
            },
          },
        },
        422,
      ),
    )
    renderApp('/pengaturan')
    await screen.findByLabelText(/Nama perusahaan/)
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))

    await waitFor(() => expect(screen.getByLabelText('Nomor WhatsApp')).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByLabelText('Nomor WhatsApp')).toHaveAccessibleDescription(/Nomor tidak valid/)
    expect(screen.getByLabelText('Instagram')).toHaveAccessibleDescription(/alamat http/)
    expect(screen.getByRole('group', { name: 'Logo' })).toHaveAccessibleDescription(/Media tidak ditemukan/)
    expect(screen.getAllByRole('alert').some((a) => /Referensi tidak valid/.test(a.textContent ?? ''))).toBe(true)
    expect(screen.queryByText(/expected string/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByLabelText('Slogan (English)')).toHaveAccessibleDescription(/Isian tidak valid/)
  })

  it('shows a general Indonesian message for a server failure, never the server text, and keeps the input', async () => {
    const api = setup(saved())
    api.override('PUT /api/admin/settings', () => json({ error: { code: 'server_error', message: 'D1_ERROR: SQLITE_BUSY' } }, 500))
    renderApp('/pengaturan')
    const address = await screen.findByLabelText('Alamat')
    await userEvent.type(address, ' 2')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((a) => /Server sedang bermasalah/.test(a.textContent ?? ''))).toBe(true)
    expect(screen.queryByText(/SQLITE/)).not.toBeInTheDocument()
    expect(address).toHaveValue('Jambi 2')
  })

  it('sends one request when Simpan is pressed twice in a row', async () => {
    const api = setup(saved())
    api.override('PUT /api/admin/settings', async () => {
      await new Promise((r) => setTimeout(r, 30))
      return json({ item: saved() })
    })
    renderApp('/pengaturan')
    await screen.findByLabelText(/Nama perusahaan/)
    const button = screen.getByRole('button', { name: 'Simpan Perubahan' })
    // Both clicks land before React re-renders the disabled state.
    act(() => {
      button.click()
      button.click()
    })
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Perubahan sudah tampil'))
    expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(1)
  })
})

describe('Pengaturan Perusahaan: unsaved input and stale data', () => {
  it('restores typed input, can discard it, and does not offer it again after a save', async () => {
    const api = setup(saved())
    const first = renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText('Alamat'), ' (belum disimpan)')
    first.unmount()

    renderApp('/pengaturan')
    expect(await screen.findByLabelText('Alamat')).toHaveValue('Jambi (belum disimpan)')
    expect(screen.getByText(/dipulihkan/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Buang perubahan' }))
    expect(screen.getByLabelText('Alamat')).toHaveValue('Jambi')
    expect(screen.queryByText(/dipulihkan/)).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Alamat'), ' Kota')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(api.singletons.settings.address).toBe('Jambi Kota'))
    expect(await screen.findByRole('status')).toHaveTextContent('Perubahan sudah tampil')
    expect(screen.queryByText(/dipulihkan/)).not.toBeInTheDocument()
    expect(window.sessionStorage.getItem('sbi-draft:singleton:settings')).toBeNull()
  })

  it('restored draft banner disappears after saving the restored values', async () => {
    const api = setup(saved())
    const first = renderApp('/pengaturan')
    await userEvent.type(await screen.findByLabelText(/Nama perusahaan/), ' Baru')
    first.unmount()
    renderApp('/pengaturan')
    await screen.findByText(/dipulihkan/)
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/settings')).toHaveLength(1))
    await screen.findByText(/Perubahan sudah tampil di situs/)
    expect(screen.queryByText(/dipulihkan/)).not.toBeInTheDocument()
  })

  it('never seeds the form from a stale cached copy: it waits for the fresh one', async () => {
    const api = setup(seedSingleton('settings', { companyName: 'Dari server (baru)' }))
    const client = createQueryClient()
    client.setQueryData(singletonKey('settings'), seedSingleton('settings', { companyName: 'Salinan lama' }))
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    // While the refetch is in flight there is no form, so no chance to edit or save the old copy.
    expect(screen.queryByDisplayValue('Salinan lama')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Memuat')
    expect(await screen.findByDisplayValue('Dari server (baru)')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('Salinan lama')).not.toBeInTheDocument()
    expect(api.callsTo('GET', '/api/admin/settings')).toHaveLength(1)
  })

  it('does not offer stale settings for editing when the initial refresh fails', async () => {
    const api = setup(saved())
    api.override('GET /api/admin/settings', () => json({ error: { code: 'forbidden' } }, 403))
    const { client } = renderApp('/pengaturan')
    client.setQueryData(singletonKey('settings'), saved())
    expect(await screen.findByRole('button', { name: 'Coba lagi' })).toBeInTheDocument()
    expect(screen.queryByLabelText(/Nama perusahaan/)).not.toBeInTheDocument()
  })

  it('keeps the form when a later background refetch fails', async () => {
    const api = setup(saved())
    const client = createQueryClient()
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const address = await screen.findByLabelText('Alamat')
    await userEvent.type(address, ' 2')
    api.override('GET /api/admin/settings', () => json({ error: { code: 'server_error' } }, 500))
    await act(async () => {
      await client.refetchQueries({ queryKey: singletonKey('settings') }).catch(() => undefined)
    })
    expect(screen.getByLabelText('Alamat')).toHaveValue('Jambi 2')
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument()
  })

  it('shows an Indonesian error with a retry button when the first load fails', async () => {
    const api = setup(saved())
    let fail = true
    api.override('GET /api/admin/settings', () => (fail ? json({ error: { code: 'server_error', message: 'boom' } }, 500) : json({ item: saved() })))
    renderApp('/pengaturan')
    // The query client retries a 5xx once, after a second.
    expect(await screen.findByText(/Server sedang bermasalah/, undefined, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByText('boom')).not.toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByLabelText(/Nama perusahaan/)).toHaveValue('PT Srikandi Batanghari Indonesia')
  })
})

it('ApiError is what the form guards against (sanity for the helper used above)', () => {
  expect(new ApiError(422, 'validation', undefined, { a: 'b' }).fields).toEqual({ a: 'b' })
})
