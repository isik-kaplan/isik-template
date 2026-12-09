import { SortableHeader } from '@/components/app/SortableHeader'
import { Table, TableHeader, TableRow } from '@/components/base/table'

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const show = vi.fn()
let held = ''
vi.mock('@/components/app/Filters/useFilterParams', () => ({ useFilterParams: () => ({ held: () => held, show }) }))

const header = () =>
  render(
    <Table>
      <TableHeader>
        <TableRow>
          <SortableHeader field="name" label="Name" />
        </TableRow>
      </TableHeader>
    </Table>
  )

describe('SortableHeader', () => {
  beforeEach(() => {
    show.mockClear()
    held = ''
  })

  it.each([
    ['', 'none', 'name', true],
    ['name', 'ascending', '-name', false],
    ['-name', 'descending', '', false],
    ['email', 'none', 'name', true],
  ])('sorted by %j, reads as %s and goes next to %j', (now, sort, next, faint) => {
    held = now
    header()

    expect(screen.getByRole('columnheader').getAttribute('aria-sort')).toBe(sort)
    // Faint while the column isn't the sort.
    const icon = screen.getByRole('columnheader').querySelector('svg')!.classList
    expect([icon.contains('size-3.5'), icon.contains('opacity-40')]).toEqual([true, faint])
    fireEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(show).toHaveBeenCalledExactlyOnceWith('ordering', next)
  })
})
