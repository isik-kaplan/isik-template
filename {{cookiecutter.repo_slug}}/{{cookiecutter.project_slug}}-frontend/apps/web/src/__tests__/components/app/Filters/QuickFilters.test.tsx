import { type QuickFilter, QuickFilters } from '@/components/app/Filters/QuickFilters'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let search = ''
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/list',
  useSearchParams: () => new URLSearchParams(search),
}))

const FILTERS: QuickFilter[] = [
  { label: 'All', count: 5, holds: {} },
  { label: 'Unread', count: 0, holds: { unread: 'true' } },
  { label: 'Security', holds: { topic: 'security' } },
]
const shown = () =>
  screen.getAllByRole('button').map(({ textContent, ariaPressed }) => [textContent, ariaPressed === 'true'])

describe('QuickFilters', () => {
  beforeEach(() => {
    search = ''
    push.mockReset()
  })

  it.each([
    ['', 'All5'],
    ['page=2&happened_from=2031-01-01', 'All5'],
    ['unread=true', 'Unread0'],
    ['topic=security', 'Security'],
    // Not one of these, but set elsewhere.
    ['topic=billing', null],
    ['topic=security&topic=billing', null],
    ['unread=true&topic=security', null],
  ])('lights for %j only %s', (asked, lit) => {
    search = asked
    render(<QuickFilters label="Show" filters={FILTERS} />)

    expect(screen.getByRole('group', { name: 'Show' })).toBeTruthy()
    expect(shown().filter(([, on]) => on)).toEqual(lit === null ? [] : [[lit, true]])
    expect(shown().map(([words]) => words)).toEqual(['All5', 'Unread0', 'Security'])
    // Nothing said of how many, rather than an empty place for it.
    expect(screen.getByRole('button', { name: 'Security' }).children).toHaveLength(0)
  })

  it('takes the place of the one before, from the first page, leaving the days', async () => {
    search = 'unread=true&page=2&happened_from=2031-01-01'
    render(<QuickFilters label="Show" filters={FILTERS} />)

    await userEvent.click(screen.getByRole('button', { name: 'Security' }))
    expect(push).toHaveBeenLastCalledWith('/list?happened_from=2031-01-01&topic=security')
    await userEvent.click(screen.getByRole('button', { name: /^All/ }))
    expect(push).toHaveBeenLastCalledWith('/list?happened_from=2031-01-01')
  })
})
