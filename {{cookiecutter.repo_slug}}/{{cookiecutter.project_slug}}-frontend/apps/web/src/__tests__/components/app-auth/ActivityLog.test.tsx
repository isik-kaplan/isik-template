import { ActivityLog } from '@/components/app-auth/ActivityLog'
import { LISTING_PAGE_SIZE } from '@/components/app/Filters/filterSpec'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
let search = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/profile/activity',
  useSearchParams: () => new URLSearchParams(search),
}))
const userHistory = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ userHistory }) }))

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
    expect(rows[2].querySelectorAll('span.text-sm')).toHaveLength(1)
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
    expect(screen.getByLabelText<HTMLInputElement>('From').value).toBe('2001-01-01')
    expect(screen.getByLabelText<HTMLInputElement>('Until').value).toBe('')
    expect(screen.getByRole('link', { name: 'Next page' }).getAttribute('href')).toContain('page=3')
    await userEvent.click(screen.getByRole('button', { name: 'Type Email addresses, Sign-ins' }))
    expect(await screen.findByRole('checkbox', { name: 'Two-factor' })).toBeTruthy()
    expect(screen.getAllByRole('radio').map((each) => each.parentElement?.textContent)).toEqual([
      'All types',
      'Only these',
    ])
    // Any of them is the only way to have several.
    expect(screen.queryByRole('group', { name: 'Match' })).toBeNull()
  })

  it('narrows to the days up to one', async () => {
    answer()
    render(await ActivityLog({ userId: 'u1', asked: { happened_until: '2001-01-03' } }))

    expect(userHistory).toHaveBeenCalledWith('u1', expect.objectContaining({ happened_until: '2001-01-03' }))
  })

  it.each([
    ['email', 'mail'],
    ['session', 'monitor-smartphone'],
    ['second_factor', 'shield-check'],
    ['user', 'user'],
  ])('pictures %s as a %s', async (part, icon) => {
    answer(event(1, part))
    render(await ActivityLog({ userId: 'u1', asked: {} }))

    const tile = screen.getByRole('listitem').querySelector(`svg.lucide-${icon}`)!.parentElement!
    expect(tile.className).toContain('bg-muted')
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
