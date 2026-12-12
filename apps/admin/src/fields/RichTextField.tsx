import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useId, useState } from 'react'
import { cn } from '@/lib/utils'
import { isAllowedLink, richTextExtensions } from './richTextExtensions'

export { richTextExtensions } from './richTextExtensions'

type Props = {
  id: string
  /** Id of the element that names the editor (the field label). */
  labelledBy: string
  /** HTML in, HTML out. An empty editor is ''. */
  value: string
  onChange: (html: string) => void
  invalid?: boolean
  describedBy?: string
}

const htmlOf = (editor: Editor) => (editor.isEmpty ? '' : editor.getHTML())

/** Tiptap destroys its editor when React hides or unmounts the field; a destroyed one has no schema. */
const usable = (editor: Editor | null): editor is Editor => !!editor && !editor.isDestroyed

/** What the admin typed into the link box, as a URL the editor accepts, or null. */
export function normalizeLink(input: string): string | null {
  const text = input.trim()
  if (isAllowedLink(text)) return text
  // "example.com/halaman": a bare host gets https://. Anything else with a scheme is refused.
  if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:[/?#]\S*)?$/i.test(text)) return `https://${text}`
  return null
}

type ToolbarItem = { label: string; text: string; run: (e: Editor) => void; active: (e: Editor) => boolean }

const items: ToolbarItem[] = [
  { label: 'Tebal', text: 'B', run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive('bold') },
  { label: 'Miring', text: 'I', run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive('italic') },
  { label: 'Daftar poin', text: '• Daftar', run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive('bulletList') },
  { label: 'Daftar nomor', text: '1. Daftar', run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive('orderedList') },
  { label: 'Judul 2', text: 'H2', run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive('heading', { level: 2 }) },
  { label: 'Judul 3', text: 'H3', run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), active: (e) => e.isActive('heading', { level: 3 }) },
]

const toolbarButton =
  'h-8 min-w-8 rounded-md border border-border bg-card px-2 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground'

export function RichTextField({ id, labelledBy, value, onChange, invalid, describedBy }: Props) {
  const linkInputId = useId()
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkText, setLinkText] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)

  const editor = useEditor({
    extensions: richTextExtensions,
    // Initialised once. Later `value` changes are applied by the effect below.
    content: value,
    onUpdate: ({ editor: e }) => onChange(htmlOf(e)),
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelledBy,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(invalid ? { 'aria-invalid': 'true' } : {}),
        class: 'min-h-40 px-3 py-2 outline-none [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-primary [&_a]:underline',
      },
    },
  })

  // Follow outside changes (draft restore, reset after save) without echoing
  // onChange and without moving the caret of someone who is typing.
  useEffect(() => {
    if (!usable(editor) || editor.isFocused) return
    if (htmlOf(editor) !== value) editor.commands.setContent(value, { emitUpdate: false })
  }, [editor, value])

  // Keep the aria attributes current; the options above are read once.
  useEffect(() => {
    if (!usable(editor)) return
    editor.setOptions({
      editorProps: {
        attributes: {
          ...editor.options.editorProps.attributes,
          'aria-invalid': invalid ? 'true' : 'false',
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        },
      },
    })
  }, [editor, invalid, describedBy])

  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => (usable(e) ? items.map((item) => item.active(e)) : items.map(() => false)),
  })
  const linkActive = useEditorState({ editor, selector: ({ editor: e }) => (usable(e) ? e.isActive('link') : false) })

  function applyLink() {
    if (!editor) return
    const href = normalizeLink(linkText)
    if (!href) {
      setLinkError('Alamat tautan harus diawali http://, https://, mailto:, atau tel:.')
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
    closeLink()
  }

  function closeLink() {
    setLinkOpen(false)
    setLinkText('')
    setLinkError(null)
    editor?.commands.focus()
  }

  return (
    <div
      className={cn(
        'rounded-md border bg-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
        invalid ? 'border-destructive' : 'border-border',
      )}
    >
      <div role="toolbar" aria-label="Format teks" className="flex flex-wrap items-center gap-1 border-b border-border p-1">
        {items.map((item, i) => (
          <button
            key={item.label}
            type="button"
            aria-label={item.label}
            aria-pressed={active[i]}
            disabled={!editor}
            className={toolbarButton}
            onClick={() => editor && item.run(editor)}
          >
            <span aria-hidden="true" className={item.label === 'Tebal' ? 'font-bold' : item.label === 'Miring' ? 'italic' : undefined}>
              {item.text}
            </span>
          </button>
        ))}
        <button
          type="button"
          aria-label="Tautan"
          aria-pressed={linkActive}
          aria-expanded={linkOpen}
          disabled={!editor}
          className={toolbarButton}
          onClick={() => {
            setLinkText(editor?.getAttributes('link').href ?? '')
            setLinkOpen((open) => !open)
            setLinkError(null)
          }}
        >
          <span aria-hidden="true">Tautan</span>
        </button>
      </div>

      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/50 p-2">
          <label htmlFor={linkInputId} className="text-sm">
            Alamat tautan
          </label>
          <input
            id={linkInputId}
            type="text"
            inputMode="url"
            value={linkText}
            placeholder="https://contoh.co.id"
            aria-invalid={linkError ? 'true' : undefined}
            className="h-8 min-w-48 flex-1 rounded-md border border-border bg-card px-2 text-sm"
            onChange={(e) => setLinkText(e.target.value)}
            onKeyDown={(e) => {
              // Enter must not submit the surrounding item form.
              if (e.key === 'Enter') {
                e.preventDefault()
                applyLink()
              } else if (e.key === 'Escape') {
                e.stopPropagation()
                closeLink()
              }
            }}
          />
          <button type="button" className={toolbarButton} onClick={applyLink}>
            Terapkan
          </button>
          {linkActive && (
            <button
              type="button"
              className={toolbarButton}
              onClick={() => {
                editor?.chain().focus().extendMarkRange('link').unsetLink().run()
                closeLink()
              }}
            >
              Hapus tautan
            </button>
          )}
          <button type="button" className={toolbarButton} onClick={closeLink}>
            Batal
          </button>
          {linkError && (
            <p role="alert" className="basis-full text-sm text-destructive">
              {linkError}
            </p>
          )}
        </div>
      )}

      <EditorContent editor={editor} />
    </div>
  )
}
