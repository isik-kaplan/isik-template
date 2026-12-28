import { fireEvent, screen, within } from '@testing-library/react'

const LOOKS = /^(text-|font-|whitespace-|max-w-|truncate|tabular-|hover:underline)/

const said = (of: Element | null | undefined, looks = LOOKS) =>
  [...(of?.classList ?? [])].filter((name) => looks.test(name)).join(' ')

/** How the last table drawn, or the one in the panel named, sets off each of its columns: its header, whether that sorts and how it looks, then
 *  its first cell's look, and that of what the cell leads with. */
export function looks(panel?: string): string[] {
  const tables = panel ? within(screen.getByRole('region', { name: panel })) : screen
  const table = tables.getAllByRole('table').at(-1)!
  const heads = [...table.querySelectorAll('th')]
  return [...table.querySelectorAll('tbody tr:first-child td')].map((cell, at) =>
    [
      `${heads[at]?.textContent ?? ''}${heads[at]?.querySelector('button, a') ? ' (sorts)' : ''}`,
      said(heads[at], /^text-right$/),
      said(cell),
      said(cell.querySelector('a, span, code')),
    ].join(' | ')
  )
}

/** What the page offers to do to rows once every one it lets be picked is. */
export function bulkActsOffered(): string[] {
  const all = screen.getByRole('checkbox', { name: 'Pick every row on this page' })
  fireEvent.click(all)
  const offered = within(screen.getByRole('toolbar')).getAllByRole('button')
  fireEvent.click(all)
  return offered.map((button) => button.textContent!)
}
