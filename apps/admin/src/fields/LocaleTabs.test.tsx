import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { Locale } from '@sbi/shared'
import { LocaleTabs } from './LocaleTabs'

function Harness({ errors = { id: false, en: false } }: { errors?: Record<Locale, boolean> }) {
  const [active, setActive] = useState<Locale>('id')
  return (
    <LocaleTabs active={active} onActiveChange={setActive} errors={errors}>
      {(locale) => <input aria-label={`isian ${locale}`} />}
    </LocaleTabs>
  )
}

describe('LocaleTabs', () => {
  it('locale tabs mark ID required and EN optional', () => {
    render(<Harness />)
    const id = screen.getByRole('tab', { name: /Indonesia/ })
    const en = screen.getByRole('tab', { name: /English/ })
    expect(within(id).getByText('Wajib')).toBeInTheDocument()
    expect(within(en).getByText('Opsional')).toBeInTheDocument()
    expect(id).toHaveAttribute('aria-selected', 'true')
    expect(en).toHaveAttribute('aria-selected', 'false')
  })

  it('tells the admin that an empty English field falls back to Indonesian', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    const panel = screen.getByRole('tabpanel', { name: /English/ })
    expect(panel).toHaveTextContent('Kosongkan untuk memakai teks Bahasa Indonesia')
  })

  it('shows one panel at a time but keeps both mounted so their values survive', async () => {
    render(<Harness />)
    expect(screen.getByRole('textbox', { name: 'isian id' })).toBeVisible()
    expect(screen.queryByRole('textbox', { name: 'isian en' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('isian en')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /English/ }))
    expect(screen.getByRole('textbox', { name: 'isian en' })).toBeVisible()
    expect(screen.getByRole('tab', { name: /English/ })).toHaveAttribute('aria-controls', screen.getByRole('tabpanel', { name: /English/ }).id)
  })

  it('shows an error dot only on the tab that has an error', () => {
    render(<Harness errors={{ id: false, en: true }} />)
    expect(within(screen.getByRole('tab', { name: /English/ })).getByRole('img', { name: 'Ada isian yang salah' })).toBeInTheDocument()
    expect(within(screen.getByRole('tab', { name: /Indonesia/ })).queryByRole('img', { name: 'Ada isian yang salah' })).not.toBeInTheDocument()
  })

  it('moves between tabs with the arrow keys', async () => {
    render(<Harness />)
    screen.getByRole('tab', { name: /Indonesia/ }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: /English/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /English/ })).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: /Indonesia/ })).toHaveAttribute('aria-selected', 'true')
  })
})
