import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeApi, json, seedItem } from '@/test-fake-api'
import { renderApp } from '@/test-utils'

afterEach(() => vi.unstubAllGlobals())

const services = () => [
  seedItem('services', 1, {
    status: 'published',
    slug: 'ekspedisi',
    translations: { id: { title: 'Jasa Ekspedisi', summary: 'Ringkas' }, en: { title: 'Freight', summary: 'Short' } },
  }),
  seedItem('services', 2, { status: 'draft', slug: 'sewa-truk', translations: { id: { title: 'Sewa Truk' } } }),
  seedItem('services', 3, { status: 'published', slug: 'sewa-tongkang', translations: { id: { title: 'Sewa Tongkang' } } }),
]

function setup(items = services()) {
  const api = createFakeApi({ items: { services: items } })
  api.install()
  return api
}

// The shell's menu is a list too, so rows are looked up inside the list named "Daftar ...".
const rows = () => within(screen.getByRole('list', { name: /^Daftar / })).getAllByRole('listitem')
const rowTitles = () => rows().map((li) => within(li).getByTestId('row-title').textContent)
const rowOf = (title: string) => rows().find((li) => within(li).getByTestId('row-title').textContent === title)!

describe('ListPage', () => {
  it('lists the items in server order with Indonesian status badges', async () => {
    setup()
    renderApp('/layanan')
    expect(await screen.findByRole('heading', { level: 1, name: 'Layanan' })).toBeInTheDocument()
    await screen.findByText('Jasa Ekspedisi')
    expect(rowTitles()).toEqual(['Jasa Ekspedisi', 'Sewa Truk', 'Sewa Tongkang'])
    expect(within(rowOf('Jasa Ekspedisi')).getByText('Terbit')).toBeInTheDocument()
    expect(within(rowOf('Sewa Truk')).getByText('Draf')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tambah layanan' })).toHaveAttribute('href', '/layanan/baru')
    expect(within(rowOf('Sewa Truk')).getByRole('link', { name: /^Ubah/ })).toHaveAttribute('href', '/layanan/2')
  })

  it('list row shows "terjemahan belum lengkap" badge when EN is empty', async () => {
    setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    expect(within(rowOf('Sewa Truk')).getByText('terjemahan belum lengkap')).toBeInTheDocument()
    expect(within(rowOf('Sewa Tongkang')).getByText('terjemahan belum lengkap')).toBeInTheDocument()
    // Ekspedisi has English for the title and the summary: complete.
    expect(within(rowOf('Jasa Ekspedisi')).queryByText('terjemahan belum lengkap')).not.toBeInTheDocument()
  })

  it('never shows the badge for kinds without translations', async () => {
    const api = createFakeApi({ items: { areas: [seedItem('areas', 1, { name: 'Jambi', province: 'Jambi', kind: 'city' })] } })
    api.install()
    renderApp('/area-layanan')
    await screen.findByText('Jambi')
    expect(screen.queryByText('terjemahan belum lengkap')).not.toBeInTheDocument()
    expect(screen.getByText(/Kota/)).toBeInTheDocument()
  })

  it('uses Tampil / Disembunyikan for clients', async () => {
    const api = createFakeApi({
      items: { clients: [seedItem('clients', 1, { name: 'PT Maju', status: 'published' }), seedItem('clients', 2, { name: 'PT Mundur' })] },
    })
    api.install()
    renderApp('/klien')
    await screen.findByText('PT Maju')
    expect(within(rowOf('PT Maju')).getByText('Tampil')).toBeInTheDocument()
    expect(within(rowOf('PT Mundur')).getByText('Disembunyikan')).toBeInTheDocument()
  })

  it("Pratinjau opens the item's public path with ?preview=1 in a new tab", async () => {
    setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    const link = within(rowOf('Sewa Truk')).getByRole('link', { name: /^Pratinjau/ })
    expect(link).toHaveAttribute('href', '/id/layanan/sewa-truk?preview=1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')).toMatch(/noopener/)
    expect(link.getAttribute('rel')).toMatch(/noreferrer/)
  })

  it('shows loading, empty and error states', async () => {
    const api = setup([])
    let release!: () => void
    api.override('GET /api/admin/services', async () => {
      await new Promise<void>((r) => (release = r))
      return json({ items: [] })
    })
    renderApp('/layanan')
    await waitFor(() => expect(release).toBeTypeOf('function'))
    expect(screen.getByRole('status')).toHaveTextContent('Memuat')
    release()
    expect(await screen.findByText(/Belum ada layanan/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tambah layanan pertama' })).toBeInTheDocument()
  })

  it('offers a retry when the list cannot be loaded, without showing the server text', async () => {
    const api = setup()
    api.override('GET /api/admin/services', () => json({ error: { code: 'server_error', message: 'D1_ERROR: no such table' } }, 500))
    renderApp('/layanan')
    // The query client retries a transient failure once, after a second.
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 })
    expect(alert).toHaveTextContent('Server sedang bermasalah')
    expect(alert).not.toHaveTextContent('D1_ERROR')
    api.clearOverride('GET /api/admin/services')
    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('Sewa Truk')).toBeInTheDocument()
  })
})

describe('ListPage reorder', () => {
  it('reorder buttons call PUT reorder with the new id order', async () => {
    const api = setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(within(rowOf('Sewa Truk')).getByRole('button', { name: 'Naikkan Sewa Truk' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/services/reorder')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/admin/services/reorder')[0]!.body).toEqual({ ids: [2, 1, 3] })
    await waitFor(() => expect(rowTitles()).toEqual(['Sewa Truk', 'Jasa Ekspedisi', 'Sewa Tongkang']))

    await userEvent.click(within(rowOf('Sewa Truk')).getByRole('button', { name: 'Turunkan Sewa Truk' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/services/reorder')).toHaveLength(2))
    expect(api.callsTo('PUT', '/api/admin/services/reorder')[1]!.body).toEqual({ ids: [1, 2, 3] })
  })

  it('disables the first "up" and last "down" button', async () => {
    setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    expect(within(rowOf('Jasa Ekspedisi')).getByRole('button', { name: 'Naikkan Jasa Ekspedisi' })).toBeDisabled()
    expect(within(rowOf('Sewa Tongkang')).getByRole('button', { name: 'Turunkan Sewa Tongkang' })).toBeDisabled()
  })

  it('moves the row at once and disables every reorder button while the request is pending', async () => {
    const api = setup()
    let release!: () => void
    api.override('PUT /api/admin/services/reorder', async () => {
      await new Promise<void>((r) => (release = r))
      return json({ ok: true })
    })
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Turunkan Jasa Ekspedisi' }))
    await waitFor(() => expect(rowTitles()).toEqual(['Sewa Truk', 'Jasa Ekspedisi', 'Sewa Tongkang']))
    for (const button of screen.getAllByRole('button', { name: /^(Naikkan|Turunkan) / })) expect(button).toBeDisabled()
    release()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Turunkan Jasa Ekspedisi' })).toBeEnabled())
  })

  it('rolls back and explains when the reorder request fails', async () => {
    const api = setup()
    api.override('PUT /api/admin/services/reorder', () => json({ error: { code: 'server_error', message: 'boom' } }, 500))
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Naikkan Sewa Truk' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Urutan tidak tersimpan')
    expect(alert).toHaveTextContent('Server sedang bermasalah')
    expect(alert).not.toHaveTextContent('boom')
    await waitFor(() => expect(rowTitles()).toEqual(['Jasa Ekspedisi', 'Sewa Truk', 'Sewa Tongkang']))
  })

  it('reloads the list when the server says the set of ids changed (422)', async () => {
    const api = setup()
    // Someone else deleted item 3 while this page was open.
    api.override('PUT /api/admin/services/reorder', () => {
      api.items.services = api.items.services.filter((i) => i.id !== 3)
      return json({ error: { code: 'validation', fields: { ids: 'Daftar id harus memuat semua item tepat satu kali' } } }, 422)
    })
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Naikkan Sewa Truk' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('sudah berubah')
    await waitFor(() => expect(rowTitles()).toEqual(['Jasa Ekspedisi', 'Sewa Truk']))
  })
})

describe('ListPage delete', () => {
  it('asks for confirmation, deletes, and refreshes the list', async () => {
    const api = setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(within(rowOf('Sewa Truk')).getByRole('button', { name: 'Hapus Sewa Truk' }))
    const dialog = screen.getByRole('alertdialog', { name: /Hapus layanan/ })
    expect(dialog).toHaveTextContent('Sewa Truk')
    expect(dialog).toHaveTextContent('tidak dapat dibatalkan')
    expect(api.callsTo('DELETE', '/api/admin/services/2')).toHaveLength(0)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus' }))
    await waitFor(() => expect(rowTitles()).toEqual(['Jasa Ekspedisi', 'Sewa Tongkang']))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Sewa Truk')
    expect(api.callsTo('DELETE', '/api/admin/services/2')).toHaveLength(1)
    // The next reorder sends the ids that are left.
    await userEvent.click(screen.getByRole('button', { name: 'Naikkan Sewa Tongkang' }))
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/services/reorder')).toHaveLength(1))
    expect(api.callsTo('PUT', '/api/admin/services/reorder')[0]!.body).toEqual({ ids: [3, 1] })
  })

  it('does nothing when the confirmation is cancelled', async () => {
    const api = setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Sewa Truk' }))
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(api.callsTo('DELETE', '/api/admin/services/2')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Hapus Sewa Truk' })).toHaveFocus()
  })

  it('cancels with Escape', async () => {
    setup()
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Sewa Truk' }))
    expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('treats 404 as already deleted: closes the dialog, says so and reloads', async () => {
    const api = setup()
    api.override('DELETE /api/admin/services/2', () => {
      api.items.services = api.items.services.filter((i) => i.id !== 2)
      return json({ error: { code: 'not_found' } }, 404)
    })
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Sewa Truk' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Hapus' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('sudah tidak ada')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(rowTitles()).toEqual(['Jasa Ekspedisi', 'Sewa Tongkang']))
  })

  it('keeps the dialog open and explains a 409', async () => {
    const api = setup()
    api.override('DELETE /api/admin/services/2', () => json({ error: { code: 'in_use', message: 'Item is in use' } }, 409))
    renderApp('/layanan')
    await screen.findByText('Sewa Truk')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Sewa Truk' }))
    const dialog = screen.getByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('tidak dapat dihapus')
    expect(dialog).not.toHaveTextContent('in use')
    expect(rowTitles()).toContain('Sewa Truk')
  })
})
