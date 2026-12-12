import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/lib/queryClient'
import { jsonResponse, mockApi } from '@/test-utils'

// A plain stub rather than vi.fn(): vitest 5 reports a rejection from a vi.fn() mock as a failed test
// even when the code under test handles it.
const resize = vi.hoisted(() => ({
  events: [] as string[],
  files: [] as File[],
  impl: async (_file: File): Promise<Blob> => new Blob(['x'], { type: 'image/jpeg' }),
}))
vi.mock('@/lib/resize', () => ({
  resizeImage: (file: File) => {
    resize.events.push('resize')
    resize.files.push(file)
    return resize.impl(file)
  },
}))
import { MediaPicker } from './MediaPicker'

const media = (id: number) => ({
  id,
  key: `media/2026/${id}.jpg`,
  mime: 'image/jpeg',
  size: 1000,
  width: 800,
  height: 600,
  createdAt: 1,
  url: `/api/dev-media/media/2026/${id}.jpg`,
  inUse: false,
})

function Harness({ initial = null, onChange }: { initial?: number | null; onChange?: (v: number | null) => void }) {
  const [value, setValue] = useState<number | null>(initial)
  const [client] = useState(createQueryClient)
  return (
    <QueryClientProvider client={client}>
      <span id="lbl">Foto utama</span>
      <MediaPicker
        id="foto"
        labelledBy="lbl"
        value={value}
        onChange={(v) => {
          onChange?.(v)
          setValue(v)
        }}
      />
      <output data-testid="value">{String(value)}</output>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  resize.events.length = 0
  resize.files.length = 0
  resize.impl = async () => new Blob(['x'], { type: 'image/jpeg' })
})
afterEach(() => vi.unstubAllGlobals())

describe('MediaPicker', () => {
  it('media field resizes with resizeImage before upload', async () => {
    const original = new File([new Uint8Array(3_000_000)], 'besar.jpg', { type: 'image/jpeg' })
    const resized = new Blob([new Uint8Array(500)], { type: 'image/jpeg' })
    resize.impl = async () => resized
    let uploaded: FormData | undefined
    const fetchMock = mockApi({
      'POST /api/admin/media': (init) => {
        resize.events.push('upload')
        uploaded = init?.body as FormData
        return jsonResponse({ item: media(7) }, 201)
      },
    })
    render(<Harness />)
    await userEvent.upload(screen.getByLabelText('Unggah gambar baru'), original)

    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('7'))
    expect(resize.events).toEqual(['resize', 'upload'])
    expect(resize.files).toEqual([original])
    // The resized blob is what goes out, in the `file` field, as multipart (no JSON content type).
    const sent = uploaded!.get('file') as File
    expect(sent.size).toBe(500)
    expect(sent.type).toBe('image/jpeg')
    const [, init] = fetchMock.mock.calls[0]!
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
  })

  it('refuses SVG and other non-images without calling the server', async () => {
    const fetchMock = mockApi({})
    render(<Harness />)
    const svg = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })
    await userEvent.upload(screen.getByLabelText('Unggah gambar baru'), svg, { applyAccept: false })
    expect(await screen.findByRole('alert')).toHaveTextContent('JPEG, PNG, atau WebP')
    expect(resize.events).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [413, { error: { code: 'payload_too_large' } }, {}, '10 MB'],
    [422, { error: { code: 'validation', fields: { file: 'content_mismatch' } } }, {}, 'tidak sesuai'],
    [429, { error: { code: 'rate_limited' } }, { 'Retry-After': '30' }, '30 detik'],
  ])('shows an Indonesian error for HTTP %i', async (status, body, headers, text) => {
        mockApi({
      'POST /api/admin/media': () =>
        new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } }),
    })
    render(<Harness />)
    await userEvent.upload(screen.getByLabelText('Unggah gambar baru'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(screen.getByTestId('value')).toHaveTextContent('null')
  })

  it('reports an unreadable image from the resizer in Indonesian', async () => {
    resize.impl = async () => {
      throw new DOMException('The source image could not be decoded.', 'InvalidStateError')
    }
    mockApi({})
    render(<Harness />)
    await userEvent.upload(screen.getByLabelText('Unggah gambar baru'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('tidak dapat dibaca')
    expect(alert).not.toHaveTextContent('decoded')
  })

  it('picks an existing image from the library with the keyboard-reachable grid', async () => {
    mockApi({ 'GET /api/admin/media': () => jsonResponse({ items: [media(3), media(2)] }) })
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Pilih dari pustaka' }))
    const options = await screen.findAllByRole('button', { name: /^Pilih gambar/ })
    expect(options).toHaveLength(2)
    options[1]!.focus()
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledWith(2)
    expect(screen.getByTestId('value')).toHaveTextContent('2')
  })

  it('shows the thumbnail of the chosen image and can clear it', async () => {
    mockApi({ 'GET /api/admin/media': () => jsonResponse({ items: [media(5)] }) })
    render(<Harness initial={5} />)
    const img = await screen.findByRole('img', { name: 'Gambar terpilih' })
    expect(img).toHaveAttribute('src', '/api/dev-media/media/2026/5.jpg')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus gambar' }))
    expect(screen.getByTestId('value')).toHaveTextContent('null')
    expect(screen.queryByRole('img', { name: 'Gambar terpilih' })).not.toBeInTheDocument()
  })
})
