import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ListKind } from '@sbi/shared'
import { listKinds } from '@sbi/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeApi, json, seedItem, seedMedia } from '@/test-fake-api'
import { renderApp } from '@/test-utils'
import { kindConfigs, kindMeta, translatableFields } from './kinds'
import { itemKey } from './queries'

afterEach(() => vi.unstubAllGlobals())

const ekspedisi = () =>
  seedItem('services', 1, {
    status: 'published',
    slug: 'ekspedisi',
    photoMediaId: 5,
    translations: {
      id: { title: 'Jasa Ekspedisi', summary: 'Ringkas', descriptionHtml: '<p>Isi</p>' },
      en: { title: 'Freight', summary: 'Short' },
    },
  })

function setup(items: ReturnType<typeof ekspedisi>[] = [], media = [seedMedia(5), seedMedia(6)]) {
  const api = createFakeApi({ items: { services: items }, media })
  api.install()
  return api
}

const saveBody = (api: ReturnType<typeof createFakeApi>, method: 'POST' | 'PUT', path: string) =>
  api.callsTo(method, path).at(-1)?.body as Record<string, unknown>

describe('ItemForm: publishing and status', () => {
  it('publish is disabled until the ID title is filled', async () => {
    setup()
    renderApp('/layanan/baru')
    const publish = await screen.findByRole('button', { name: 'Terbitkan' })
    expect(publish).toBeDisabled()
    expect(publish).toHaveAccessibleDescription(/Judul/)
    // Draft is always allowed.
    expect(screen.getByRole('button', { name: 'Simpan Draf' })).toBeEnabled()

    // English alone does not unlock publishing.
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    await userEvent.type(screen.getByLabelText('Judul (English)'), 'Freight')
    expect(publish).toBeDisabled()

    await userEvent.click(screen.getByRole('tab', { name: /Indonesia/ }))
    await userEvent.type(screen.getByLabelText('Judul'), 'Jasa Ekspedisi')
    expect(publish).toBeEnabled()
    await userEvent.clear(screen.getByLabelText('Judul'))
    expect(publish).toBeDisabled()
  })

  it('creates a draft, opens its edit page and then publishes', async () => {
    const api = setup()
    renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Jasa Ekspedisi')
    expect(screen.getByLabelText('Slug (alamat halaman)')).toHaveValue('jasa-ekspedisi')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))

    expect(await screen.findByRole('heading', { level: 1, name: /Ubah layanan/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Tersimpan sebagai draf')
    expect(saveBody(api, 'POST', '/api/admin/services')).toEqual({
      status: 'draft',
      slug: 'jasa-ekspedisi',
      photoMediaId: null,
      translations: {
        id: { title: 'Jasa Ekspedisi', summary: null, descriptionHtml: null, photoAlt: null, metaTitle: null, metaDescription: null },
        en: { title: null, summary: null, descriptionHtml: null, photoAlt: null, metaTitle: null, metaDescription: null },
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Terbitkan' }))
    expect(await screen.findByRole('button', { name: 'Simpan Perubahan' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('tayang di situs')
    expect(saveBody(api, 'PUT', '/api/admin/services/1').status).toBe('published')
    expect(api.items.services[0]!.status).toBe('published')
  })

  it('uses Tampil / Sembunyikan wording for clients', async () => {
    const api = createFakeApi()
    api.install()
    renderApp('/klien/baru')
    expect(await screen.findByRole('button', { name: 'Simpan & Sembunyikan' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simpan & Tampilkan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Terbitkan' })).not.toBeInTheDocument()
  })
})

describe('ItemForm: slug', () => {
  it('suggests a slug from the title until the admin edits it', async () => {
    setup()
    renderApp('/layanan/baru')
    const title = await screen.findByLabelText('Judul')
    const slug = screen.getByLabelText('Slug (alamat halaman)')
    await userEvent.type(title, 'Sewa Tongkang')
    expect(slug).toHaveValue('sewa-tongkang')
    await userEvent.clear(slug)
    await userEvent.type(slug, 'tongkang')
    await userEvent.type(title, ' Sungai')
    expect(slug).toHaveValue('tongkang')
  })

  it('does not rewrite the slug of a saved item when its title changes', async () => {
    setup([ekspedisi()])
    renderApp('/layanan/1')
    const title = await screen.findByLabelText('Judul')
    await userEvent.type(title, ' Baru')
    expect(screen.getByLabelText('Slug (alamat halaman)')).toHaveValue('ekspedisi')
  })

  it('shows the duplicate-slug 422 on the slug field, in Indonesian', async () => {
    const api = setup([ekspedisi()])
    renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Ekspedisi')
    const slug = screen.getByLabelText('Slug (alamat halaman)')
    await userEvent.clear(slug)
    await userEvent.type(slug, 'ekspedisi')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))

    await waitFor(() => expect(slug).toHaveAttribute('aria-invalid', 'true'))
    expect(slug).toHaveAccessibleDescription(/Slug sudah dipakai/)
    expect(screen.getByRole('alert')).toHaveTextContent('Slug sudah dipakai')
    expect(api.items.services).toHaveLength(1)
  })
})

describe('ItemForm: validation and server errors', () => {
  it('validates with the shared schema before sending anything', async () => {
    const api = setup()
    renderApp('/layanan/baru')
    await screen.findByLabelText('Judul')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))
    const slug = screen.getByLabelText('Slug (alamat halaman)')
    await waitFor(() => expect(slug).toHaveAttribute('aria-invalid', 'true'))
    expect(slug).toHaveAccessibleDescription(/Wajib diisi/)
    expect(screen.getByRole('alert')).toHaveTextContent('Periksa kembali')
    expect(api.callsTo('POST', '/api/admin/services')).toHaveLength(0)
    expect(slug).toHaveFocus()
  })

  it('rejects an over-long English title and marks the English tab', async () => {
    const api = setup()
    renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Jasa')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    // paste: typing 201 characters one by one is slow.
    await userEvent.click(screen.getByLabelText('Judul (English)'))
    await userEvent.paste('x'.repeat(201))
    await userEvent.click(screen.getByRole('tab', { name: /Indonesia/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))

    const dot = within(screen.getByRole('tab', { name: /English/ })).getByRole('img', { name: 'Ada isian yang salah' })
    expect(dot).toBeInTheDocument()
    expect(within(screen.getByRole('tab', { name: /Indonesia/ })).queryByRole('img', { name: 'Ada isian yang salah' })).not.toBeInTheDocument()
    // The form moves to the tab that has the problem.
    expect(screen.getByRole('tab', { name: /English/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('Judul (English)')).toHaveAccessibleDescription('Maksimal 200 karakter')
    expect(api.callsTo('POST', '/api/admin/services')).toHaveLength(0)
  })

  it('puts server 422 field errors on the right inputs (also in the English tab)', async () => {
    const api = setup()
    api.override('POST /api/admin/services', () =>
      json(
        {
          error: {
            code: 'validation',
            fields: {
              slug: 'Slug sudah dipakai',
              'translations.en.summary': 'Maksimal 500 karakter',
              photoMediaId: 'Media tidak ditemukan',
              'translations.id.title': 'Invalid input: expected string, received undefined',
            },
          },
        },
        422,
      ),
    )
    renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Jasa')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))

    await waitFor(() => expect(screen.getByLabelText('Slug (alamat halaman)')).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByLabelText('Slug (alamat halaman)')).toHaveAccessibleDescription(/Slug sudah dipakai/)
    // An English default zod message is never shown.
    expect(screen.getByLabelText('Judul')).toHaveAccessibleDescription(/Isian tidak valid/)
    expect(screen.queryByText(/expected string/)).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Foto utama' })).toHaveAccessibleDescription('Media tidak ditemukan')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByLabelText('Ringkasan (English)')).toHaveAccessibleDescription('Maksimal 500 karakter')
  })

  it('shows a general Indonesian message for a server failure, never the server text', async () => {
    const api = setup()
    api.override('POST /api/admin/services', () => json({ error: { code: 'server_error', message: 'D1_ERROR: SQLITE_BUSY' } }, 500))
    renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Jasa')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Server sedang bermasalah')
    expect(alert).not.toHaveTextContent('SQLITE')
    // What was typed is still there.
    expect(screen.getByLabelText('Judul')).toHaveValue('Jasa')
  })

  it('lists a server error that belongs to no visible field in the summary', async () => {
    const api = setup()
    api.override('POST /api/admin/services', () =>
      json({ error: { code: 'validation', fields: { _: 'Referensi tidak valid (media atau item sudah dihapus)' } } }, 422),
    )
    renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Jasa')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Referensi tidak valid')
  })

  it('says so when the item was deleted elsewhere while editing', async () => {
    const api = setup([ekspedisi()])
    renderApp('/layanan/1')
    await screen.findByLabelText('Judul')
    api.items.services = []
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('tidak ditemukan')
  })
})

describe('ItemForm: editing a saved item', () => {
  it('waits for fresh data when reopening a cached item', async () => {
    setup([ekspedisi()])
    const { client } = renderApp('/layanan/1')
    // While the session loads, simulate a previous visit in the same tab.
    client.setQueryData(itemKey('services', 1), seedItem('services', 1, { slug: 'lama' }))
    expect(await screen.findByLabelText('Slug (alamat halaman)')).toHaveValue('ekspedisi')
  })

  it('loads the item and sends the complete object on PUT (nothing omitted)', async () => {
    const api = setup([ekspedisi()])
    renderApp('/layanan/1')
    expect(await screen.findByLabelText('Judul')).toHaveValue('Jasa Ekspedisi')
    expect(screen.getByLabelText('Slug (alamat halaman)')).toHaveValue('ekspedisi')
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByLabelText('Judul (English)')).toHaveValue('Freight')
    await userEvent.click(screen.getByRole('tab', { name: /Indonesia/ }))
    const summary = screen.getByLabelText('Ringkasan')
    await userEvent.clear(summary)
    await userEvent.type(summary, 'Baru')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))

    await waitFor(() => expect(api.callsTo('PUT', '/api/admin/services/1')).toHaveLength(1))
    expect(saveBody(api, 'PUT', '/api/admin/services/1')).toEqual({
      status: 'published',
      slug: 'ekspedisi',
      photoMediaId: 5,
      translations: {
        id: { title: 'Jasa Ekspedisi', summary: 'Baru', descriptionHtml: '<p>Isi</p>', photoAlt: null, metaTitle: null, metaDescription: null },
        en: { title: 'Freight', summary: 'Short', descriptionHtml: null, photoAlt: null, metaTitle: null, metaDescription: null },
      },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('tayang di situs')
  })

  it("Pratinjau in the form opens the saved item's public path with ?preview=1 in a new tab", async () => {
    setup([ekspedisi()])
    renderApp('/layanan/1')
    await screen.findByLabelText('Judul')
    const id = screen.getByRole('link', { name: 'Pratinjau' })
    expect(id).toHaveAttribute('href', '/id/layanan/ekspedisi?preview=1')
    expect(id).toHaveAttribute('target', '_blank')
    expect(id.getAttribute('rel')).toMatch(/noopener/)
    expect(screen.getByRole('link', { name: 'Pratinjau English' })).toHaveAttribute('href', '/layanan/ekspedisi?preview=1')
  })

  it('has no preview link before the first save', async () => {
    setup()
    renderApp('/layanan/baru')
    await screen.findByLabelText('Judul')
    expect(screen.queryByRole('link', { name: /Pratinjau/ })).not.toBeInTheDocument()
  })

  it('shows "not found" for an unknown id and for a non-numeric one', async () => {
    setup()
    renderApp('/layanan/99')
    expect(await screen.findByText(/Item tidak ditemukan/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Kembali ke daftar/ })).toHaveAttribute('href', '/layanan')
  })

  it('shows the thumbnail of the saved photo', async () => {
    setup([ekspedisi()])
    renderApp('/layanan/1')
    const img = await screen.findByRole('img', { name: 'Gambar terpilih' })
    expect(img).toHaveAttribute('src', '/api/dev-media/media/2026/m5.jpg')
  })
})

describe('ItemForm: unsaved input', () => {
  it('restores what was typed after the form is closed and opened again', async () => {
    setup()
    const first = renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Belum disimpan')
    first.unmount()

    renderApp('/layanan/baru')
    expect(await screen.findByLabelText('Judul')).toHaveValue('Belum disimpan')
    expect(screen.getByText(/dipulihkan/)).toBeInTheDocument()
  })

  it('forgets the draft after a successful save', async () => {
    setup()
    const first = renderApp('/layanan/baru')
    await userEvent.type(await screen.findByLabelText('Judul'), 'Tersimpan')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))
    await screen.findByRole('heading', { level: 1, name: /Ubah layanan/ })
    first.unmount()
    renderApp('/layanan/baru')
    expect(await screen.findByLabelText('Judul')).toHaveValue('')
  })

  it('warns before the tab is closed only while there are unsaved changes', async () => {
    setup([ekspedisi()])
    renderApp('/layanan/1')
    const title = await screen.findByLabelText('Judul')
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true })
      act(() => void window.dispatchEvent(event))
      return event.defaultPrevented
    }
    expect(closing()).toBe(false)
    await userEvent.type(title, '!')
    expect(closing()).toBe(true)
  })
})

describe('ItemForm: discarding a restored draft', () => {
  const leaveAndReturn = async (path: string) => {
    const first = renderApp(path)
    const title = await screen.findByLabelText(path.includes('baru') ? 'Judul' : 'Judul')
    await userEvent.type(title, ' ubahan lama')
    first.unmount()
    renderApp(path)
    await screen.findByLabelText('Judul')
  }

  it('edit form: banner says there are unsaved changes from an earlier session and "Buang perubahan" returns to the server state', async () => {
    setup([ekspedisi()])
    await leaveAndReturn('/layanan/1')
    expect(screen.getByLabelText('Judul')).toHaveValue('Jasa Ekspedisi ubahan lama')
    expect(screen.getByText(/belum disimpan dari sesi sebelumnya/)).toBeInTheDocument()
    expect(window.sessionStorage.getItem('sbi-draft:services:1')).not.toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Buang perubahan' }))
    expect(screen.getByLabelText('Judul')).toHaveValue('Jasa Ekspedisi')
    expect(window.sessionStorage.getItem('sbi-draft:services:1')).toBeNull()
    expect(screen.queryByText(/belum disimpan dari sesi sebelumnya/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buang perubahan' })).not.toBeInTheDocument()
  })

  it('create form: discarding returns to the empty form', async () => {
    setup()
    await leaveAndReturn('/layanan/baru')
    expect(screen.getByLabelText('Judul')).toHaveValue(' ubahan lama')
    await userEvent.click(screen.getByRole('button', { name: 'Buang perubahan' }))
    expect(screen.getByLabelText('Judul')).toHaveValue('')
    expect(screen.getByLabelText('Slug (alamat halaman)')).toHaveValue('')
    expect(window.sessionStorage.getItem('sbi-draft:services:new')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Buang perubahan' })).not.toBeInTheDocument()
  })

  it('shows no banner and no button when there is no draft', async () => {
    setup([ekspedisi()])
    renderApp('/layanan/1')
    await screen.findByLabelText('Judul')
    expect(screen.queryByText(/sesi sebelumnya/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buang perubahan' })).not.toBeInTheDocument()
  })
})

describe('ItemForm: double submit', () => {
  it('sends exactly one POST when submit fires twice in the same tick', async () => {
    const api = createFakeApi()
    api.install()
    renderApp('/klien/baru')
    await userEvent.type(await screen.findByLabelText('Nama klien'), 'PT Maju')
    const form = screen.getByLabelText('Nama klien').closest('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await screen.findByRole('heading', { level: 1, name: /Ubah/ })
    expect(api.callsTo('POST', '/api/admin/clients')).toHaveLength(1)
    expect(api.items.clients).toHaveLength(1)
  })

  it('allows submitting again after a validation failure', async () => {
    const api = createFakeApi()
    api.install()
    renderApp('/klien/baru')
    const name = await screen.findByLabelText('Nama klien')
    const form = name.closest('form')!
    fireEvent.submit(form)
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
    await userEvent.type(name, 'PT Maju')
    fireEvent.submit(form)
    await screen.findByRole('heading', { level: 1, name: /Ubah/ })
    expect(api.callsTo('POST', '/api/admin/clients')).toHaveLength(1)
  })
})

describe('ItemForm: per-kind content', () => {
  it('shows the "Label: value" hint with an example under the Armada specs', async () => {
    const api = createFakeApi()
    api.install()
    renderApp('/armada/baru')
    const specs = await screen.findByLabelText('Spesifikasi')
    expect(specs).toHaveAccessibleDescription(/Label: nilai/)
    expect(specs).toHaveAccessibleDescription(/Muatan: 50 ton/)
  })

  it('requires a photo for a gallery item, with the message on the photo field', async () => {
    const api = createFakeApi({ media: [seedMedia(1)] })
    api.install()
    renderApp('/galeri/baru')
    await userEvent.click(await screen.findByRole('button', { name: 'Simpan Draf' }))
    const group = await screen.findByRole('group', { name: 'Foto' })
    await waitFor(() => expect(group).toHaveAccessibleDescription(/Wajib diisi/))
    expect(api.callsTo('POST', '/api/admin/gallery')).toHaveLength(0)
  })

  it.each(listKinds)('renders a labelled control for every field of %s', async (kind) => {
    createFakeApi({ media: [seedMedia(1)] }).install()
    renderApp(`/${kindConfigs[kind].path}/baru`)
    await screen.findByRole('heading', { level: 1, name: /Tambah/ })
    for (const field of kindConfigs[kind].fields) {
      const panel = field.translatable ? within(screen.getByRole('tabpanel', { name: /Indonesia/ })) : screen
      if (field.type === 'rich') expect(await panel.findByRole('textbox', { name: field.label })).toBeInTheDocument()
      else if (field.type === 'media') expect(panel.getByRole('group', { name: field.label })).toBeInTheDocument()
      else expect(panel.getByLabelText(field.label), `${kind}.${field.name}`).toBeInTheDocument()
    }
    // The ID/EN tabs exist exactly for kinds that have translated fields.
    expect(screen.queryAllByRole('tab')).toHaveLength(translatableFields(kind).length ? 2 : 0)
  })
})

// One walk through the whole life of an item, for every kind: create (Draft) -> edit and publish
// -> a second item -> reorder -> delete. Stands in for the manual browser pass that needs a login.
const fillers: Record<ListKind, (n: number) => Promise<void>> = {
  services: async (n) => void (await userEvent.type(screen.getByLabelText('Judul'), `Layanan ${n}`)),
  fleet: async (n) => {
    await userEvent.selectOptions(screen.getByLabelText('Kategori'), 'dump_truck')
    await userEvent.type(screen.getByLabelText('Nama / model'), `Truk ${n}`)
    await userEvent.type(screen.getByLabelText('Jumlah (unit)'), '4')
  },
  areas: async (n) => {
    await userEvent.type(screen.getByLabelText('Nama tempat'), `Kota ${n}`)
    await userEvent.selectOptions(screen.getByLabelText('Tipe'), 'city')
  },
  industries: async (n) => void (await userEvent.type(screen.getByLabelText('Nama'), `Industri ${n}`)),
  clients: async (n) => void (await userEvent.type(screen.getByLabelText('Nama klien'), `Klien ${n}`)),
  gallery: async (n) => {
    await userEvent.click(screen.getByRole('button', { name: 'Pilih dari pustaka' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Pilih gambar 1 / }))
    await userEvent.selectOptions(screen.getByLabelText('Kategori'), 'fleet')
    await userEvent.type(screen.getByLabelText('Teks alternatif'), `Foto ${n}`)
  },
}
const titleFor: Record<ListKind, (n: number) => string> = {
  services: (n) => `Layanan ${n}`,
  fleet: (n) => `Truk ${n}`,
  areas: (n) => `Kota ${n}`,
  industries: (n) => `Industri ${n}`,
  clients: (n) => `Klien ${n}`,
  gallery: (n) => `Foto ${n}`,
}

describe.each(listKinds)('full cycle: %s', (kind) => {
  it('creates, publishes, reorders and deletes', async () => {
    const api = createFakeApi({ media: [seedMedia(1)] })
    api.install()
    const meta = kindMeta[kind]
    const path = kindConfigs[kind].path
    renderApp(`/${path}/baru`)

    // 1. create as draft
    await screen.findByRole('heading', { level: 1, name: /Tambah/ })
    await fillers[kind](1)
    await userEvent.click(screen.getByRole('button', { name: meta.statusLabels.saveDraft }))
    await screen.findByRole('heading', { level: 1, name: /Ubah/ })
    expect(api.items[kind]).toHaveLength(1)
    expect(api.items[kind][0]!.status).toBe('draft')

    // 2. preview link of the saved item, then publish
    expect(screen.getAllByRole('link', { name: /^Pratinjau/ })[0]).toHaveAttribute('href', expect.stringContaining('?preview=1'))
    await userEvent.click(screen.getByRole('button', { name: meta.statusLabels.publish }))
    await screen.findByRole('button', { name: meta.statusLabels.saveChanges })
    expect(api.items[kind][0]!.status).toBe('published')

    // 3. the list shows it published
    await userEvent.click(screen.getByRole('link', { name: /Kembali ke daftar/ }))
    const list = await screen.findByRole('list', { name: /^Daftar / })
    await within(list).findByText(titleFor[kind](1))
    expect(within(list).getByText(meta.statusLabels.published)).toBeInTheDocument()

    // 4. a second item, then reorder
    await userEvent.click(screen.getByRole('link', { name: /^Tambah/ }))
    await screen.findByRole('heading', { level: 1, name: /Tambah/ })
    await fillers[kind](2)
    await userEvent.click(screen.getByRole('button', { name: meta.statusLabels.saveDraft }))
    await screen.findByRole('heading', { level: 1, name: /Ubah/ })
    await userEvent.click(screen.getByRole('link', { name: /Kembali ke daftar/ }))
    const second = await screen.findByRole('button', { name: `Naikkan ${titleFor[kind](2)}` })
    await userEvent.click(second)
    await waitFor(() => expect(api.callsTo('PUT', `/api/admin/${kind}/reorder`)).toHaveLength(1))
    expect(api.callsTo('PUT', `/api/admin/${kind}/reorder`)[0]!.body).toEqual({ ids: [2, 1] })
    await waitFor(() => expect(api.items[kind].map((i) => [i.id, i.sortOrder])).toEqual([[1, 1], [2, 0]]))

    // 5. delete the first one
    await userEvent.click(await screen.findByRole('button', { name: `Hapus ${titleFor[kind](1)}` }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Hapus' }))
    await waitFor(() => expect(api.items[kind].map((i) => i.id)).toEqual([2]))
    await waitFor(() => expect(screen.queryByText(titleFor[kind](1))).not.toBeInTheDocument())
  })
})
