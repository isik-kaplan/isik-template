import { Inbox } from '@/components/app-auth/Inbox'
import { LISTING_PAGE_SIZE } from '@/components/app/Filters/filterSpec'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
let search = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/profile/notifications',
  useSearchParams: () => new URLSearchParams(search),
}))
{%- if cookiecutter.offline != "excluded" %}
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => ({ copy: null }) }))
{%- endif %}
const notifications = vi.fn()
const notificationCounts = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ notifications, notificationCounts }) }))

const AT = '2001-01-02T03:04:05Z'
const item = (id: string, read_at: string | null = AT) => ({ id, message: `Notice ${id}`, read_at, created_at: AT })

function answer(page: object | undefined, unread?: number) {
  notifications.mockImplementation(async (query: { page_size: number }) =>
    query.page_size === 1 ? { data: unread === undefined ? undefined : { count: unread } } : { data: page }
  )
}

describe('Inbox', () => {
  beforeEach(() => {
    search = ''
    notifications.mockReset()
    notificationCounts.mockResolvedValue({ data: { total: 2, unread: 1, counts: { security: 2 } } })
  })

  it('shows the first page, with everything as it is and how to narrow it', async () => {
    answer({ total_pages: 1, results: [item('a'), item('b')] }, 0)

    render(await Inbox({ asked: {} }))

    expect(notifications.mock.calls).toEqual([
      [{ page: 1, page_size: LISTING_PAGE_SIZE }],
      [{ unread: true, page_size: 1 }],
    ])
    expect(screen.getAllByRole('listitem').map((row) => row.querySelector('.font-medium')?.textContent)).toEqual([
      'Notice a',
      'Notice b',
    ])
    expect(notificationCounts).toHaveBeenCalledExactlyOnceWith({})
    // Only the topics there are.
    const chips = within(screen.getByRole('group', { name: 'Show' })).getAllByRole('button')
    expect(chips.map(({ textContent, ariaPressed }) => [textContent, ariaPressed])).toEqual([
      ['All2', 'true'],
      ['Unread1', 'false'],
      ['Security2', 'false'],
    ])
    expect(screen.queryByText('Mark all read')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('asks for the page and the unread ones the address names, and keeps both in its links', async () => {
    search = 'unread=true&page=2'
    answer({ total_pages: 3, results: [item('a', null)] }, 60)

    render(await Inbox({ asked: { unread: 'true', page: '2' } }))

    expect(notifications).toHaveBeenCalledWith(
      expect.objectContaining({ unread: 'true', page: 2, page_size: LISTING_PAGE_SIZE })
    )
    expect(screen.getByRole('button', { name: /^Unread/ }).ariaPressed).toBe('true')
    expect(screen.getByRole('link', { name: 'Next page' }).getAttribute('href')).toContain('unread=true&page=3')
    expect(screen.getByText('Mark all read')).toBeTruthy()
  })

  it('narrows to a topic and to days, which are counted for too', async () => {
    answer({ total_pages: 1, results: [item('a')] }, 0)
    const days = { happened_from: '2001-01-01', happened_until: '2001-01-03' }

    render(await Inbox({ asked: { topic: 'security', kind: 'x', ...days } }))

    expect(notifications).toHaveBeenCalledWith({ topic: ['security'], ...days, page: 1, page_size: LISTING_PAGE_SIZE })
    expect(notificationCounts).toHaveBeenCalledWith(days)
  })

  it('offers marking all read when the unread ones are on another page', async () => {
    answer({ total_pages: 2, results: [item('a')] }, 1)

    render(await Inbox({ asked: {} }))

    expect(screen.queryByRole('button', { name: 'Mark read' })).toBeNull()
    expect(screen.getByText('Mark all read')).toBeTruthy()
  })

  it('shows the rows of the page it is on, and not those of the one before', async () => {
    answer({ total_pages: 2, results: [item('a')] }, 0)
    const { rerender } = render(await Inbox({ asked: {} }))

    answer({ total_pages: 2, results: [item('b')] }, 0)
    rerender(await Inbox({ asked: { page: '2' } }))

    expect(screen.getByText('Notice b')).toBeTruthy()
    expect(screen.queryByText('Notice a')).toBeNull()
  })

  it('keeps the filter while it finds nothing, so it can be taken off', async () => {
    answer({ total_pages: 1, results: [] }, 0)

    render(await Inbox({ asked: { unread: 'true' } }))

    expect(screen.getByText('Nothing here.')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Show' })).toBeTruthy()
  })

  it('says there is nothing in an empty inbox, and when it could not be read', async () => {
    answer({ total_pages: 1, results: [] }, 0)
    const { unmount } = render(await Inbox({ asked: {} }))
    expect(screen.getByText('Nothing to tell you yet.')).toBeTruthy()
    unmount()

    answer(undefined)
    notificationCounts.mockResolvedValue({ data: undefined })
    render(await Inbox({ asked: {} }))
    expect(screen.getByText('Nothing to tell you yet.')).toBeTruthy()
    expect(screen.queryByText('Mark all read')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
