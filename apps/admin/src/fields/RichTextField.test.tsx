import { Editor } from '@tiptap/react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RichTextField } from './RichTextField'
import { isAllowedLink, richTextExtensions } from './richTextExtensions'

// What the server keeps (packages/core/src/sanitize.ts ALLOWED_TAGS).
const SERVER_TAGS = new Set(['p', 'br', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'a'])

describe('richTextExtensions', () => {
  const names = () => new Editor({ extensions: richTextExtensions }).extensionManager.extensions.map((e) => e.name)

  it('RichTextField extensions exclude image and iframe', () => {
    const list = names()
    for (const banned of ['image', 'iframe', 'codeBlock', 'code', 'horizontalRule', 'blockquote', 'strike', 'underline', 'youtube', 'table']) {
      expect(list, banned).not.toContain(banned)
    }
    for (const wanted of ['bold', 'italic', 'heading', 'bulletList', 'orderedList', 'listItem', 'link']) {
      expect(list, wanted).toContain(wanted)
    }
  })

  it('produces only nodes and marks the server keeps', () => {
    const editor = new Editor({ extensions: richTextExtensions })
    expect(Object.keys(editor.schema.nodes).sort()).toEqual(['bulletList', 'doc', 'hardBreak', 'heading', 'listItem', 'orderedList', 'paragraph', 'text'])
    expect(Object.keys(editor.schema.marks).sort()).toEqual(['bold', 'italic', 'link'])
  })

  it('drops disallowed markup that is pasted or loaded', () => {
    const editor = new Editor({
      extensions: richTextExtensions,
      content:
        '<h1>Besar</h1><p><img src="x" onerror="alert(1)"><iframe src="https://evil.test"></iframe><u>u</u> <s>s</s> <a href="javascript:alert(1)">bad</a> <a href="https://ok.test/">ok</a></p><blockquote><p>q</p></blockquote><pre><code>c</code></pre><hr><script>alert(1)</script>',
    })
    const html = editor.getHTML()
    const tags = [...html.matchAll(/<\/?([a-z0-9]+)/gi)].map((m) => m[1]!.toLowerCase())
    for (const tag of tags) expect(SERVER_TAGS.has(tag), `${tag} in ${html}`).toBe(true)
    expect(html).not.toMatch(/img|iframe|script|javascript:|<h1|<hr|<pre|<code/i)
    expect(html).toContain('https://ok.test/')
  })

  it('refuses javascript:, data: and relative link targets', () => {
    expect(isAllowedLink('https://a.test')).toBe(true)
    expect(isAllowedLink('http://a.test')).toBe(true)
    expect(isAllowedLink('mailto:a@b.test')).toBe(true)
    expect(isAllowedLink('tel:+6287872611698')).toBe(true)
    for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', '/relatif', 'ftp://a.test', '']) {
      expect(isAllowedLink(bad), bad).toBe(false)
    }
  })
})

function Harness({ initial = '', spy }: { initial?: string; spy?: (v: string) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <span id="lbl">Deskripsi</span>
      <RichTextField id="rt" labelledBy="lbl" value={value} onChange={(v) => { spy?.(v); setValue(v) }} />
      <output data-testid="out">{value}</output>
      <button type="button" onClick={() => setValue('<p>dari luar</p>')}>set luar</button>
    </>
  )
}

describe('RichTextField', () => {
  it('survives React StrictMode (effects run twice, the editor is destroyed and rebuilt)', async () => {
    render(
      <StrictMode>
        <Harness initial="<h2>Judul</h2>" />
      </StrictMode>,
    )
    expect(await screen.findByRole('heading', { level: 2, name: 'Judul' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('textbox', { name: 'Deskripsi' }))
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Daftar poin' }))
    await waitFor(() => expect(screen.getByTestId('out').textContent).toContain('<ul>'))
  })

  it('has only the planned toolbar buttons', async () => {
    render(<Harness />)
    const toolbar = await screen.findByRole('toolbar', { name: 'Format teks' })
    const names = Array.from(toolbar.querySelectorAll('button')).map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(names).toEqual(['Tebal', 'Miring', 'Daftar poin', 'Daftar nomor', 'Judul 2', 'Judul 3', 'Tautan'])
  })

  // jsdom does not turn typed characters into ProseMirror transactions, so the
  // tests change the document through the toolbar (selection and Backspace do work).
  it('labels the editor and reports toolbar changes as HTML', async () => {
    const spy = vi.fn()
    render(<Harness initial="<p>Halo</p>" spy={spy} />)
    const editor = await screen.findByRole('textbox', { name: 'Deskripsi' })
    await userEvent.click(editor)
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Daftar poin' }))
    await waitFor(() => expect(screen.getByTestId('out').textContent).toBe('<ul><li><p>Halo</p></li></ul>'))
    expect(spy).toHaveBeenLastCalledWith('<ul><li><p>Halo</p></li></ul>')
    expect(screen.getByRole('button', { name: 'Daftar poin' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('applies bold from the toolbar', async () => {
    render(<Harness initial="<p>x</p>" />)
    const editor = await screen.findByRole('textbox', { name: 'Deskripsi' })
    await userEvent.click(editor)
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Tebal' }))
    await waitFor(() => expect(screen.getByTestId('out').textContent).toBe('<p><strong>x</strong></p>'))
  })

  it('emits an empty string, not <p></p>, when everything is deleted', async () => {
    render(<Harness initial="<p>a</p>" />)
    const editor = await screen.findByRole('textbox', { name: 'Deskripsi' })
    await userEvent.click(editor)
    await userEvent.keyboard('{Control>}a{/Control}{Backspace}')
    await waitFor(() => expect(screen.getByTestId('out').textContent).toBe(''))
  })

  it('shows the initial HTML and follows later outside changes without echoing onChange', async () => {
    const spy = vi.fn()
    render(<Harness initial="<h2>Judul</h2>" spy={spy} />)
    expect(await screen.findByRole('heading', { level: 2, name: 'Judul' })).toBeInTheDocument()
    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'set luar' }))
    })
    expect(await screen.findByText('dari luar')).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })

  it('does not accept a javascript: link from the link form', async () => {
    render(<Harness initial="<p>teks</p>" />)
    const editor = await screen.findByRole('textbox', { name: 'Deskripsi' })
    await userEvent.click(editor)
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Tautan' }))
    await userEvent.type(screen.getByLabelText('Alamat tautan'), 'javascript:alert(1)')
    await userEvent.click(screen.getByRole('button', { name: 'Terapkan' }))
    expect(screen.getByRole('alert')).toHaveTextContent('http://')
    expect(screen.getByTestId('out').textContent).not.toContain('javascript')
  })

  it('applies an https link', async () => {
    render(<Harness initial="<p>teks</p>" />)
    const editor = await screen.findByRole('textbox', { name: 'Deskripsi' })
    await userEvent.click(editor)
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Tautan' }))
    await userEvent.type(screen.getByLabelText('Alamat tautan'), 'example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Terapkan' }))
    await waitFor(() => expect(screen.getByTestId('out').textContent).toContain('href="https://example.com"'))
  })
})
