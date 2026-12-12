import { screen, render, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { describe, expect, it } from 'vitest'
import { LegalDocsField } from './LegalDocsField'

type Values = { legalDocs: { name: string; number: string }[] }

function Harness({ initial = [], onValues }: { initial?: Values['legalDocs']; onValues?: (v: Values) => void }) {
  const form = useForm<Values>({ defaultValues: { legalDocs: initial } })
  return (
    <form
      onSubmit={form.handleSubmit((v) => {
        onValues?.(v)
      })}
    >
      <span id="legal-label">Dokumen legalitas</span>
      <LegalDocsField id="legal" labelledBy="legal-label" control={form.control as never} register={form.register as never} name="legalDocs" />
      <button type="submit">Kirim</button>
    </form>
  )
}

const rows = () => screen.queryAllByRole('group', { name: /^Dokumen \d+$/ })
const add = () => screen.getByRole('button', { name: 'Tambah dokumen' })

describe('LegalDocsField', () => {
  it('legal docs field adds and removes rows and stops at 20', async () => {
    render(<Harness />)
    expect(rows()).toHaveLength(0)
    expect(screen.getByText('Belum ada dokumen.')).toBeInTheDocument()

    for (let i = 0; i < 20; i++) await userEvent.click(add())
    expect(rows()).toHaveLength(20)
    expect(add()).toBeDisabled()
    expect(add()).toHaveAccessibleDescription(/Maksimal 20 dokumen/)
    expect(screen.getByText(/Maksimal 20 dokumen tercapai/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Hapus dokumen 20' }))
    expect(rows()).toHaveLength(19)
    expect(add()).toBeEnabled()
    expect(screen.queryByText(/Maksimal 20 dokumen tercapai/)).not.toBeInTheDocument()

    // Down to nothing again.
    for (let i = 19; i >= 1; i--) await userEvent.click(screen.getByRole('button', { name: `Hapus dokumen ${i}` }))
    expect(rows()).toHaveLength(0)
    expect(screen.getByText('Belum ada dokumen.')).toBeInTheDocument()
  })

  it('moves focus into a new row, and keeps typed values with their row when a middle row is removed', async () => {
    render(<Harness initial={[{ name: 'NIB', number: '111' }, { name: 'NPWP', number: '222' }, { name: 'SIUP', number: '333' }]} />)
    expect(rows()).toHaveLength(3)

    await userEvent.click(add())
    await waitFor(() => expect(screen.getByLabelText('Nama dokumen 4')).toHaveFocus())

    // Edit the third row, then remove the second: the edit must stay with SIUP.
    await userEvent.type(screen.getByLabelText('Nomor dokumen 3'), '-X')
    await userEvent.click(screen.getByRole('button', { name: 'Hapus dokumen 2' }))
    expect(rows()).toHaveLength(3)
    expect(screen.getByLabelText('Nama dokumen 1')).toHaveValue('NIB')
    expect(screen.getByLabelText('Nama dokumen 2')).toHaveValue('SIUP')
    expect(screen.getByLabelText('Nomor dokumen 2')).toHaveValue('333-X')
    expect(screen.getByLabelText('Nama dokumen 3')).toHaveValue('')
    // Focus lands on the row that took the removed row's place.
    expect(screen.getByLabelText('Nama dokumen 2')).toHaveFocus()
  })

  it('removing the last row focuses the add button', async () => {
    render(<Harness initial={[{ name: 'NIB', number: '1' }]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Hapus dokumen 1' }))
    expect(add()).toHaveFocus()
  })

  it('every control is reachable by keyboard and the remove button names its row', async () => {
    render(<Harness initial={[{ name: 'NIB', number: '1' }]} />)
    const group = screen.getByRole('group', { name: 'Dokumen 1' })
    const remove = within(group).getByRole('button', { name: 'Hapus dokumen 1' })
    await userEvent.tab()
    expect(within(group).getByLabelText('Nama dokumen 1')).toHaveFocus()
    await userEvent.tab()
    expect(within(group).getByLabelText('Nomor dokumen 1')).toHaveFocus()
    await userEvent.tab()
    expect(remove).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(rows()).toHaveLength(0)
  })
})
