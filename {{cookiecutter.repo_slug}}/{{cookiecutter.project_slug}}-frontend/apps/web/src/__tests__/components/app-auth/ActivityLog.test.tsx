import { ActivityLog } from '@/components/app-auth/ActivityLog'
import { LISTING_PAGE_SIZE } from '@/components/app/Filters/filterSpec'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
let search = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/profile/activity',
  useSearchParams: () => new URLSearchParams(search),
}))
const userHistory = vi.fn()
const userHistoryCounts = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ userHistory, userHistoryCounts }) }))

const AT = '2001-01-02T03:04:05Z'
const event = (id: number, part: string, rest: object = {}) => ({
  event_id: id,
  part,
  action: 'insert',
  about: null,
  changes: null,
  support_by: null,
  event_created_at: AT,
  ...rest,
})

function answer(...results: object[]) {
  userHistory.mockResolvedValue({ data: { total_pages: 1, results } })
}

describe('ActivityLog', () => {
  beforeEach(() => {
    search = ''
    userHistory.mockReset()
    userHistoryCounts.mockReset()
    userHistoryCounts.mockResolvedValue({ data: { total: 9, counts: { email: 4, session: 5 } } })
  })

  it('lists what happened by day, newest first as the API answers', async () => {
    answer(
      event(7, 'email', { about: 'second@example.test', event_created_at: new Date().toISOString() }),
      // Another part's row may have the same number.
      event(7, 'session', { about: 'curl/8' }),
      event(1, 'user')
    )

    render(await ActivityLog({ userId: 'u1', asked: {} }))

    expect(screen.getAllByRole('region').map((day) => day.getAttribute('aria-label'))).toEqual([
      'Today',
      'January 2, 2001',
    ])
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Today',
      'January 2, 2001',
    ])
    const rows = screen.getAllByRole('listitem')
    const time = new Intl.DateTimeFormat('en', { timeStyle: 'short' }).format(new Date(AT))
    expect(rows[0].textContent).toContain('Email address addedsecond@example.test')
    expect(rows[1].textContent).toBe(`Signed incurl${time}`)
    // Nothing more to say, so no empty line.
    expect(rows[2].textContent).toBe(`Account created${time}`)
    expect(rows[2].querySelector('time')?.getAttribute('datetime')).toBe(AT)
    expect(rows[2].querySelector('time')!.previousElementSibling!.children).toHaveLength(1)
  })

  it('shows a part it has no picture for all the same', async () => {
    answer(event(1, 'yours', { about: 'It' }))

    render(await ActivityLog({ userId: 'u1', asked: {} }))

    expect(screen.getByRole('listitem').textContent).toContain('Something changed on your account.It')
    expect(screen.getByRole('listitem').querySelector('svg.lucide-circle')).toBeTruthy()
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('says who from support did it', async () => {
    answer(event(1, 'session', { support_by: 'Sam' }), event(2, 'session'))

    render(await ActivityLog({ userId: 'u1', asked: {} }))

    const rows = screen.getAllByRole('listitem')
    expect(rows[0].textContent).toContain('By Sam, from support')
    expect(rows[1].textContent).not.toContain('from support')
  })
{%- endif %}

  it('asks for the types, days and page the address names, and nothing else', async () => {
    search = 'part=email&part=session&happened_from=2001-01-01'
    userHistory.mockResolvedValue({ data: { total_pages: 3, results: [event(1, 'email')] } })

    render(
      await ActivityLog({
        userId: 'u1',
        asked: { part: ['email', 'session', 'made-up'], happened_from: '2001-01-01', page: '2', actor: 'x' },
      })
    )

    expect(userHistory).toHaveBeenCalledExactlyOnceWith('u1', {
      part: ['email', 'session'],
      happened_from: '2001-01-01',
      page: 2,
      page_size: LISTING_PAGE_SIZE,
    })
    expect(userHistoryCounts).toHaveBeenCalledExactlyOnceWith('u1', { happened_from: '2001-01-01' })
    expect(screen.getByRole('link', { name: 'Next page' }).getAttribute('href')).toContain('page=3')
  })

  it('offers each type there is, with how many, and all of them', async () => {
    search = 'part=email'
    answer(event(1, 'email'))
    render(await ActivityLog({ userId: 'u1', asked: { part: 'email' } }))

    const chips = () => within(screen.getByRole('group', { name: 'Type' })).getAllByRole('button')
    expect(chips().map(({ textContent, ariaPressed }) => [textContent, ariaPressed])).toEqual([
      ['All9', 'false'],
      ['Email addresses4', 'true'],
      ['Sign-ins5', 'false'],
    ])
  })

  it('offers only all of them where the types could not be counted', async () => {
    userHistoryCounts.mockResolvedValue({ data: undefined })
    answer(event(1, 'email'))
    render(await ActivityLog({ userId: 'u1', asked: {} }))

    expect(within(screen.getByRole('group', { name: 'Type' })).getAllByRole('button')).toHaveLength(1)
  })

  it('says what changed and from what, the old value struck out', async () => {
    const changes = { first_name: ['Ada', 'Grace'], last_name: ['', 'Hopper'], password: null, username: ['ada', ''] }
    answer(event(1, 'user', { action: 'update', changes, about: 'left out' }))
    render(await ActivityLog({ userId: 'u1', asked: {} }))

    const [title, ...lines] = screen.getByRole('listitem').querySelector('time')!.previousElementSibling!.children
    expect([title.textContent, title.className]).toEqual(['Account updated', 'font-medium'])
    expect(lines.map(({ textContent }) => textContent).sort()).toEqual([
      'First name Ada to Grace',
      'Last name Hopper',
      'Password',
      'Username ada',
    ])
    expect([...document.querySelectorAll('del')].map(({ textContent }) => textContent)).toEqual(['Ada', 'ada'])
    expect([...document.querySelectorAll('ins')].map(({ textContent }) => textContent)).toEqual(['Grace', 'Hopper'])
  })

  it('narrows to the days up to one', async () => {
    answer()
    render(await ActivityLog({ userId: 'u1', asked: { happened_until: '2001-01-03' } }))

    expect(userHistory).toHaveBeenCalledWith('u1', expect.objectContaining({ happened_until: '2001-01-03' }))
  })

  it.each([
    ['email', 'mail', 'bg-muted'],
    ['session', 'monitor-smartphone', 'bg-muted'],
    ['second_factor', 'shield-check', 'bg-primary/15'],
    ['user', 'user', 'bg-muted'],
  ])('pictures %s as a %s, lit where it is about signing in', async (part, icon, look) => {
    answer(event(1, part))
    render(await ActivityLog({ userId: 'u1', asked: {} }))

    const tile = screen.getByRole('listitem').querySelector(`svg.lucide-${icon}`)!.parentElement!
    expect(tile.className).toContain(look)
  })

  it.each([
    [{}, 'Nothing to show yet.'],
    [{ part: 'email' }, 'Nothing matches these filters.'],
  ])('says there is nothing for %j', async (asked, words) => {
    userHistory.mockResolvedValue({ data: undefined })

    render(await ActivityLog({ userId: 'u1', asked }))

    expect(screen.getByText(words)).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
