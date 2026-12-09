import { VariablesPanel } from '@/components/app-admin/VariablesPanel'
import type { RichTextVariable } from '@/components/app/VariableChip'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const OPEN = '{' + '{'

const VARIABLES: RichTextVariable[] = [
  {
    name: 'company',
    label: 'Company name',
    snapshot: true,
    value: 'Acme',
    source: null,
    frozen_at: '2026-12-07T10:00:00Z',
  },
  { name: 'version', label: 'Version', snapshot: true, value: null, source: 'version.label', frozen_at: null },
  { name: 'contact', label: 'Contact', snapshot: false, value: 'help@acme.test', source: null, frozen_at: null },
]

describe('VariablesPanel', () => {
  it('lists each variable with its name, whether it freezes, and its value, source or when it froze', () => {
    render(<VariablesPanel variables={VARIABLES} />)

    const panel = screen.getByRole('region', { name: 'Variables' })
    expect(panel.textContent).toContain('What the text may name.')
    const rows = within(panel).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Company name'),
      expect.stringContaining('Version'),
      expect.stringContaining('Contact'),
    ])
    expect(rows[0].textContent).toContain(OPEN + 'company}}')
    expect(rows[0].textContent).toContain('Frozen on publish')
    expect(rows[0].textContent).toContain('Acme')
    expect(rows[0].textContent).toContain('Frozen Dec 7, 2026, 10:00 AM')
    expect(within(rows[0]).getByText('Frozen on publish').getAttribute('data-variant')).toBe('secondary')
    expect(within(rows[2]).getByText('Live').getAttribute('data-variant')).toBe('outline')
    expect(rows[1].textContent).toContain('version.label')
    expect(rows[1].textContent).not.toMatch(/Frozen Dec/)
    expect(rows[2].textContent).not.toContain('Frozen')
    expect(screen.queryByRole('button', { name: 'Insert' })).toBeNull()
  })

  it('puts a variable in when it may', async () => {
    const onInsert = vi.fn()
    render(<VariablesPanel variables={VARIABLES} onInsert={onInsert} />)

    await userEvent.click(screen.getAllByRole('button', { name: 'Insert' })[1])

    expect(onInsert).toHaveBeenCalledWith('version')
  })
})
