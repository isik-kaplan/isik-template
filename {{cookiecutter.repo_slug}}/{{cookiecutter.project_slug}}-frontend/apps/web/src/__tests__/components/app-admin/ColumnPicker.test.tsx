import { ColumnPicker } from '@/components/app-admin/ColumnPicker'

import type { Chosen, ColumnGroup } from '@/lib/peopleExport'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const LABELS = {
  label: 'Labels',
  columns: [
    {
      key: 'labellings',
      label: 'Label',
      layouts: ['joined', 'numbered'],
      fields: [
        { key: 'labellings.name', label: 'name' },
        { key: 'labellings.added_by', label: 'added by' },
      ],
    },
  ],
} as unknown as ColumnGroup
const PERSON = { label: 'Person', columns: [{ key: 'email', label: 'Email' }] } as unknown as ColumnGroup

async function opened(group: ColumnGroup, chosen: Chosen) {
  const onChange = vi.fn()
  render(<ColumnPicker group={group} chosen={chosen} onChange={onChange} />)
  await userEvent.click(screen.getByRole('button'))
  return onChange
}
const checked = (role: string, name: string) => (screen.getByRole(role, { name }) as HTMLInputElement).checked

describe('ColumnPicker', () => {
  it('counts what is ticked in it alone, and says nothing of none', () => {
    const none = { columns: [], numbered: [] }
    const { rerender } = render(<ColumnPicker group={PERSON} chosen={none} onChange={vi.fn()} />)
    expect(screen.getByRole('button').textContent).toBe('Person')
    const chosen = { columns: ['email', 'labellings.name'], numbered: [] }
    rerender(<ColumnPicker group={PERSON} chosen={chosen} onChange={vi.fn()} />)
    expect(screen.getByRole('button').textContent).toBe('Person1')
  })

  it('adds a field after those ticked before it, and takes one away', async () => {
    const chosen = { columns: ['email', 'labellings.added_by'], numbered: ['labellings'] }
    const onChange = await opened(LABELS, chosen)
    expect([checked('checkbox', 'name'), checked('checkbox', 'added by')]).toEqual([false, true])

    await userEvent.click(screen.getByRole('checkbox', { name: 'name' }))
    expect(onChange).toHaveBeenLastCalledWith({
      columns: ['email', 'labellings.added_by', 'labellings.name'],
      numbered: ['labellings'],
    })
    await userEvent.click(screen.getByRole('checkbox', { name: 'added by' }))
    expect(onChange).toHaveBeenLastCalledWith({ columns: ['email'], numbered: ['labellings'] })
  })

  it.each([
    ['Numbered columns', ['memberships'], ['memberships', 'labellings']],
    ['All in one column', ['memberships', 'labellings'], ['memberships']],
  ])('lays out what somebody may have several of: %s', async (name, numbered, then) => {
    const onChange = await opened(LABELS, { columns: [], numbered })
    expect(checked('radio', name)).toBe(false)
    await userEvent.click(screen.getByRole('radio', { name }))
    expect(onChange).toHaveBeenCalledWith({ columns: [], numbered: then })
  })

  it('keeps the layouts of two kinds of data in one group apart', async () => {
    const notes = { ...LABELS.columns[0], key: 'notes', fields: [{ key: 'notes.text', label: 'text' }] }
    const two = { ...LABELS, columns: [...LABELS.columns, notes] } as ColumnGroup
    await opened(two, { columns: [], numbered: ['notes'] })
    const laid = screen.getAllByRole('group', { name: 'Where somebody has several' })
    expect(laid).toHaveLength(2)
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(new Set(radios.map((radio) => radio.name)).size).toBe(2)
    expect(radios.map((radio) => radio.checked)).toEqual([true, false, false, true])
  })

  it('has no layout to pick for what somebody has one of', async () => {
    await opened(PERSON, { columns: [], numbered: [] })
    expect(screen.queryByRole('radio')).toBeNull()
  })
})
