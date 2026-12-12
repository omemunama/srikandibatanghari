import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { kindMeta } from '@/pages/list/kinds'
import { StatusToggle } from './StatusToggle'

const labels = kindMeta.services.statusLabels
const clientLabels = kindMeta.clients.statusLabels

describe('StatusToggle', () => {
  it('offers Draf and Terbitkan for an unsaved or draft item, and blocks Terbitkan until allowed', async () => {
    const onSave = vi.fn()
    const { rerender } = render(
      <StatusToggle saved={null} labels={labels} canPublish={false} publishHint="Isi Judul dalam Bahasa Indonesia." pending={false} onSave={onSave} />,
    )
    const publish = screen.getByRole('button', { name: 'Terbitkan' })
    expect(publish).toBeDisabled()
    expect(publish).toHaveAccessibleDescription('Isi Judul dalam Bahasa Indonesia.')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Draf' }))
    expect(onSave).toHaveBeenCalledWith('draft')

    rerender(<StatusToggle saved="draft" labels={labels} canPublish pending={false} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: 'Terbitkan' }))
    expect(onSave).toHaveBeenLastCalledWith('published')
  })

  it('for a published item saves changes in place or unpublishes', async () => {
    const onSave = vi.fn()
    render(<StatusToggle saved="published" labels={labels} canPublish pending={false} onSave={onSave} />)
    expect(screen.getByText('Terbit')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    expect(onSave).toHaveBeenLastCalledWith('published')
    await userEvent.click(screen.getByRole('button', { name: 'Jadikan Draf' }))
    expect(onSave).toHaveBeenLastCalledWith('draft')
  })

  it('disables every button while a save is pending', () => {
    render(<StatusToggle saved="draft" labels={labels} canPublish pending onSave={vi.fn()} />)
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
  })

  it('uses Tampil / Sembunyikan wording for clients', () => {
    render(<StatusToggle saved="published" labels={clientLabels} canPublish pending={false} onSave={vi.fn()} />)
    expect(screen.getByText('Tampil')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sembunyikan' })).toBeInTheDocument()
    expect(screen.queryByText('Draf')).not.toBeInTheDocument()
  })
})
