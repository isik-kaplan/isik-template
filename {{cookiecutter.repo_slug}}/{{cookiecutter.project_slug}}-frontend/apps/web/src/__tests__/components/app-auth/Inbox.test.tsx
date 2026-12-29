import { Inbox } from '@/components/app-auth/Inbox'
import { LISTING_PAGE_SIZE } from '@/components/app/Filters/filterSpec'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
const notificationKinds = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ notifications, notificationKinds }) }))

const AT = '2001-01-02T03:04:05Z'
const kind = (name: string, label: string | null, policy = 'mandatory', channel = 'inbox') => ({
  kind: name,
  label,
  channels: { [channel]: { policy } },
})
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
    notificationKinds.mockResolvedValue({ data: [] })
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
    const show = screen.getByLabelText<HTMLSelectElement>('Show')
    expect(Array.from(show.options).map(({ value, text }) => [value, text])).toEqual([
      ['any', 'Everything'],
      ['true', 'Unread'],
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
    expect(screen.getByLabelText<HTMLSelectElement>('Show').value).toBe('true')
    expect(screen.getByRole('link', { name: 'Next page' }).getAttribute('href')).toContain('unread=true&page=3')
    expect(screen.getByText('Mark all read')).toBeTruthy()
  })

  it('narrows to several types at once, of those that reach an inbox', async () => {
    search = 'kind=token_created&kind=yours'
    notificationKinds.mockResolvedValue({
      data: [
        kind('token_created', 'New tokens'),
        kind('yours', null, 'default_on'),
        kind('mailed', 'Mailed', 'never'),
        kind('posted', 'Posted', 'mandatory', 'email'),
      ],
    })
    answer({ total_pages: 1, results: [item('a')] }, 0)

    render(await Inbox({ asked: { kind: ['token_created', 'yours', 'mailed'] } }))

    expect(notifications).toHaveBeenCalledWith(expect.objectContaining({ kind: ['token_created', 'yours'] }))
    await userEvent.click(screen.getByRole('button', { name: 'Type New tokens, yours' }))
    const choices = await screen.findAllByRole('checkbox')
    expect(screen.getAllByRole('radio').map((each) => each.parentElement?.textContent)).toEqual([
      'All types',
      'Only these',
    ])
    expect(choices.map((choice) => choice.parentElement?.textContent)).toEqual(['New tokens', 'yours'])
  })

  it('still lists them when the types could not be read', async () => {
    notificationKinds.mockResolvedValue({ data: undefined })
    answer({ total_pages: 1, results: [item('a')] }, 0)

    render(await Inbox({ asked: {} }))

    expect(screen.getByText('Notice a')).toBeTruthy()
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
    expect(screen.getByLabelText('Show')).toBeTruthy()
  })

  it('offers nothing to narrow in an empty inbox, nor when it could not be read', async () => {
    answer({ total_pages: 1, results: [] }, 0)
    const { unmount } = render(await Inbox({ asked: {} }))
    expect(screen.getByText('Nothing to tell you yet.')).toBeTruthy()
    expect(screen.queryByLabelText('Show')).toBeNull()
    unmount()

    answer(undefined)
    render(await Inbox({ asked: {} }))
    expect(screen.getByText('Nothing to tell you yet.')).toBeTruthy()
    expect(screen.queryByText('Mark all read')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
