import { RowTable } from '@/components/app-admin/pages/RowTable'

import type { Translate } from '@/i18n/config'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

type Row = { id: string }
const table = {
  rows: [{ id: 'a' }, { id: 'b' }],
  keyOf: ({ id }: Row) => id,
  empty: 'None.',
  // The words' key, and whom they name.
  t: ((key: string, { name = '' } = {}) => `${key} ${name}`.trim()) as unknown as Translate,
}
const cell = ({ id }: Row) => id
const pick = { named: ({ id }: Row) => `row ${id}`, acts: <p>acts</p> }
const boxes = () => screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))

describe('RowTable', () => {
  it('has no header where no column has a name', () => {
    render(<RowTable {...table} fields={[{ cell }]} />)
    expect(screen.queryAllByRole('columnheader')).toEqual([])
    expect(screen.getAllByRole('row')).toHaveLength(2)
  })

  it('sorts from the header of a field it may be sorted by, and from no other', () => {
    render(
      <RowTable
        {...table}
        sort={['id']}
        fields={[
          { name: 'id', label: 'Id', cell },
          { name: 'other', label: 'Other', cell },
          { label: 'Third', cell },
        ]}
      />
    )
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Id'])
  })

  it('offers every row to be picked, even with no column named', () => {
    render(<RowTable {...table} fields={[{ cell }]} pick={pick} />)
    expect(boxes()).toEqual(['auth:adminSelectAll', 'auth:adminSelectRow row a', 'auth:adminSelectRow row b'])
    expect(screen.getByText('acts')).toBeTruthy()
  })

  it('offers only those it applies to', () => {
    const some = { ...pick, only: ({ id }: Row) => id === 'b' }
    render(<RowTable {...table} fields={[{ cell }]} pick={some} />)
    expect(boxes()).toEqual(['auth:adminSelectAll', 'auth:adminSelectRow row b'])
  })
})
