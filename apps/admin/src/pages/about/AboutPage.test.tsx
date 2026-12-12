import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeApi, json, seedMedia, seedSingleton } from '@/test-fake-api'
import { renderApp } from '@/test-utils'

afterEach(() => vi.unstubAllGlobals())

const saved = () =>
  seedSingleton('about', {
    foundedYear: 2015,
    photoMediaId: 5,
    legalDocs: [{ name: 'NIB', number: '123' }, { name: 'NPWP' }],
    translations: {
      id: { title: 'Tentang Kami', bodyHtml: '<p>Profil perusahaan</p>', vision: 'Visi kami' },
      en: { title: 'About Us' },
    },
  })

function setup(initial = seedSingleton('about')) {
  const api = createFakeApi({ singletons: { about: initial }, media: [seedMedia(5)] })
  api.install()
  return api
}

const putBody = (api: ReturnType<typeof createFakeApi>) => api.callsTo('PUT', '/api/admin/about').at(-1)?.body as Record<string, any>
const save = () => screen.getByRole('button', { name: 'Simpan Perubahan' })

describe('Halaman Tentang Kami', () => {
  it('about page has no status control', async () => {
    setup(saved())
    renderApp('/tentang')
    await screen.findByLabelText('Tahun berdiri')

    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Status saat ini/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /terbit|draf|sembunyi|tampilkan|status/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /status/i })).not.toBeInTheDocument()
    // Instead it says the change is live, and offers one save button.
    expect(screen.getAllByText(/Perubahan langsung tampil di situs/).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /^Simpan/ })).toHaveLength(1)
  })

  it('shows the saved record, including legal documents and the English text', async () => {
    setup(saved())
    renderApp('/tentang')
    expect(await screen.findByLabelText('Tahun berdiri')).toHaveValue(2015)
    expect(screen.getByLabelText('Nama dokumen 1')).toHaveValue('NIB')
    expect(screen.getByLabelText('Nomor dokumen 1')).toHaveValue('123')
    expect(screen.getByLabelText('Nama dokumen 2')).toHaveValue('NPWP')
    expect(screen.getByLabelText('Nomor dokumen 2')).toHaveValue('')
    expect(screen.getByLabelText('Judul')).toHaveValue('Tentang Kami')
    expect(await screen.findByRole('img', { name: 'Gambar terpilih' })).toHaveAttribute('src', '/api/dev-media/media/2026/m5.jpg')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByLabelText('Judul (English)')).toHaveValue('About Us')
  })

  it('sends the complete object on PUT: legal docs trimmed, blank rows dropped, English kept', async () => {
    const api = setup(saved())
    renderApp('/tentang')
    await screen.findByLabelText('Tahun berdiri')
    // Wait for the editor so the body goes out as it was saved.
    await screen.findByRole('textbox', { name: /Isi halaman/ })

    await userEvent.click(screen.getByRole('button', { name: 'Tambah dokumen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tambah dokumen' }))
    await userEvent.type(screen.getByLabelText('Nama dokumen 3'), '  SIUP  ')
    await userEvent.type(screen.getByLabelText('Nomor dokumen 3'), ' 77 ')
    // Row 4 stays blank.
    await userEvent.click(save())

    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/about')).toHaveLength(1))
    expect(putBody(api)).toEqual({
      foundedYear: 2015,
      photoMediaId: 5,
      legalDocs: [
        { name: 'NIB', number: '123' },
        { name: 'NPWP', number: null },
        { name: 'SIUP', number: '77' },
      ],
      translations: {
        id: { title: 'Tentang Kami', bodyHtml: '<p>Profil perusahaan</p>', vision: 'Visi kami', mission: null, metaTitle: null, metaDescription: null },
        en: { title: 'About Us', bodyHtml: null, vision: null, mission: null, metaTitle: null, metaDescription: null },
      },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Perubahan sudah tampil di situs')
    // The form shows what the server stored: the blank row is gone.
    expect(screen.queryByLabelText('Nama dokumen 4')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Nama dokumen 3')).toHaveValue('SIUP')
  })

  it('a number without a name is an inline error on that row and nothing is sent', async () => {
    const api = setup()
    renderApp('/tentang')
    await screen.findByLabelText('Tahun berdiri')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah dokumen' }))
    await userEvent.type(screen.getByLabelText('Nomor dokumen 1'), '999')
    await userEvent.click(save())

    const name = screen.getByLabelText('Nama dokumen 1')
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
    expect(name).toHaveAccessibleDescription('Nama dokumen wajib diisi bila nomor diisi')
    await waitFor(() => expect(name).toHaveFocus())
    expect(within(screen.getByRole('alert')).getByText(/Dokumen 1 \(nama\)/)).toBeInTheDocument()
    expect(api.callsTo('PUT', '/api/admin/about')).toHaveLength(0)
  })

  it('rejects a founding year in the future and a non-year', async () => {
    const api = setup()
    renderApp('/tentang')
    const year = await screen.findByLabelText('Tahun berdiri')
    await userEvent.type(year, '2999')
    await userEvent.click(save())
    await waitFor(() => expect(year).toHaveAttribute('aria-invalid', 'true'))
    expect(year).toHaveAccessibleDescription('Tahun tidak boleh di masa depan')
    expect(api.callsTo('PUT', '/api/admin/about')).toHaveLength(0)
  })

  it('save, close, open again: the values come back from the server', async () => {
    const api = setup()
    const first = renderApp('/tentang')
    await userEvent.type(await screen.findByLabelText('Tahun berdiri'), '2010')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah dokumen' }))
    await userEvent.type(screen.getByLabelText('Nama dokumen 1'), 'NIB')
    await userEvent.type(screen.getByLabelText('Nomor dokumen 1'), '555')
    await userEvent.type(screen.getByLabelText('Judul'), 'Profil')
    await userEvent.type(screen.getByLabelText('Visi'), 'Maju')
    await userEvent.click(save())
    await screen.findByText(/Perubahan sudah tampil di situs/, { selector: '[role=status]' })
    first.unmount()

    renderApp('/tentang')
    expect(await screen.findByLabelText('Tahun berdiri')).toHaveValue(2010)
    expect(screen.getByLabelText('Nama dokumen 1')).toHaveValue('NIB')
    expect(screen.getByLabelText('Nomor dokumen 1')).toHaveValue('555')
    expect(screen.getByLabelText('Judul')).toHaveValue('Profil')
    expect(screen.getByLabelText('Visi')).toHaveValue('Maju')
    expect(screen.queryByText(/dipulihkan/)).not.toBeInTheDocument()
    expect(api.singletons.about.legalDocs).toEqual([{ name: 'NIB', number: '555' }])
  })

  it('emptying every legal document clears them on the server (full replace)', async () => {
    const api = setup(saved())
    renderApp('/tentang')
    await screen.findByLabelText('Tahun berdiri')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus dokumen 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus dokumen 1' }))
    await userEvent.click(save())
    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/about')).toHaveLength(1))
    expect(putBody(api).legalDocs).toEqual([])
    expect(api.singletons.about.legalDocs).toEqual([])
  })

  it('puts a server 422 on a legal doc row at the row the admin sees, even when blank rows were left out', async () => {
    const api = setup()
    // Row 1 is blank (left out of the request), so the server's row 0 is the form's row 2.
    api.override('PUT /api/admin/about', () => json({ error: { code: 'validation', fields: { 'legalDocs.0.name': 'Maksimal 200 karakter' } } }, 422))
    renderApp('/tentang')
    await screen.findByLabelText('Tahun berdiri')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah dokumen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tambah dokumen' }))
    await userEvent.type(screen.getByLabelText('Nama dokumen 2'), 'NIB')
    await userEvent.click(save())
    const second = screen.getByLabelText('Nama dokumen 2')
    await waitFor(() => expect(second).toHaveAttribute('aria-invalid', 'true'))
    expect(second).toHaveAccessibleDescription('Maksimal 200 karakter')
    expect(screen.getByLabelText('Nama dokumen 1')).not.toHaveAttribute('aria-invalid')
  })

  it('sends one request when Simpan is pressed twice in a row', async () => {
    const api = setup(saved())
    api.override('PUT /api/admin/about', async () => {
      await new Promise((r) => setTimeout(r, 30))
      return json({ item: saved() })
    })
    renderApp('/tentang')
    await screen.findByLabelText('Tahun berdiri')
    const button = save()
    act(() => {
      button.click()
      button.click()
    })
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Perubahan sudah tampil'))
    expect(api.callsTo('PUT', '/api/admin/about')).toHaveLength(1)
  })
})
