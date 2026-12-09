import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('Table', () => {
  it('draws a scrolling, bordered table whose every part takes an extra class', () => {
    const { container } = render(
      <Table className="t" containerClassName="c">
        <TableHeader className="h">
          <TableRow className="r">
            <TableHead className="th">Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="b">
          <TableRow>
            <TableCell className="td">alice</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )

    const slots = Object.fromEntries(
      [...container.querySelectorAll('[data-slot]')].map((part) => [part.getAttribute('data-slot'), part.className])
    )
    expect(slots['table-container']).toBe('relative w-full overflow-x-auto border c')
    expect(slots['table']).toBe('w-full caption-bottom text-xs/relaxed t')
    expect(slots['table-header']).toBe('bg-muted [&_tr]:border-b h')
    expect(slots['table-body']).toBe('[&_tr:last-child]:border-0 b')
    expect(screen.getAllByRole('row')[0].className).toBe('border-b transition-colors hover:bg-muted/50 r')
    expect(screen.getByRole('columnheader').className).toContain('uppercase')
    expect(screen.getByRole('columnheader').className).toContain('th')
    expect(screen.getByRole('cell').className).toBe('px-4 py-3 align-middle td')
  })
})
