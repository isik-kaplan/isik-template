import { startTransition } from 'react'

import { DayRangeFilter } from '@/components/app/Filters/DayRangeFilter'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let search = ''
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/list',
  useSearchParams: () => new URLSearchParams(search),
}))

describe('DayRangeFilter', () => {
  beforeEach(() => {
    search = 'happened_from=2031-03-04&happened_until=2031-03-04&unread=true&page=2'
    push.mockReset()
  })

  it('holds the days in the address, marking those that have something', async () => {
    const daysWithSome = vi.fn(async () => ({ data: { days: ['2031-03-02'] } }))
    vi.useFakeTimers({ now: new Date('2031-03-10T12:00:00Z'), toFake: ['Date'] })
    render(<DayRangeFilter daysWithSome={daysWithSome} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mar 4, 2031' }))

    expect(daysWithSome).toHaveBeenCalledExactlyOnceWith(expect.anything(), '2031-03')
    await userEvent.click(await screen.findByRole('button', { name: 'March 2, 2031, has some' }))
    vi.useRealTimers()
    expect(push).toHaveBeenCalledExactlyOnceWith('/list?unread=true&happened_from=2031-03-02&happened_until=2031-03-02')
  })

  it('shows the day picked while its page is still on the way', async () => {
    let come: () => void = () => {}
    push.mockImplementation(() => startTransition(() => new Promise<void>((resolve) => (come = resolve))))
    vi.useFakeTimers({ now: new Date('2031-03-10T12:00:00Z'), toFake: ['Date'] })
    render(<DayRangeFilter daysWithSome={async () => ({})} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mar 4, 2031' }))
    await userEvent.click(screen.getByRole('button', { name: 'March 2, 2031' }))
    vi.useRealTimers()

    expect(screen.getByRole('button', { name: 'Mar 2, 2031' })).toBeTruthy()
    await act(async () => come())
  })

  it('marks nothing where the days could not be read', async () => {
    render(<DayRangeFilter daysWithSome={async () => ({})} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mar 4, 2031' }))
    await act(async () => {})

    expect(screen.queryByRole('button', { name: /has some/ })).toBeNull()
  })
})
