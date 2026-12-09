import { ListTable } from '@/components/app/ListTable'
import { TableBody, TableCell, TableRow } from '@/components/base/table'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('ListTable', () => {
  it('says the empty line instead of a table with no rows', () => {
    render(
      <ListTable rows={0} empty="No groups.">
        <TableBody />
      </ListTable>
    )

    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText('No groups.').tagName).toBe('P')
    // Under a drawn tree, not one growing: nothing is loading.
    expect(document.querySelector('.tree--drawn svg')).toBeTruthy()
  })

  it('draws the table borderless, the panel around it having one', () => {
    const { container } = render(
      <ListTable rows={1} empty="No groups.">
        <TableBody>
          <TableRow>
            <TableCell>ops</TableCell>
          </TableRow>
        </TableBody>
      </ListTable>
    )

    expect(screen.getByRole('cell').textContent).toBe('ops')
    expect(screen.queryByText('No groups.')).toBeNull()
    expect(container.querySelector('[data-slot="table-container"]')?.className).toContain('border-0')
  })
})
