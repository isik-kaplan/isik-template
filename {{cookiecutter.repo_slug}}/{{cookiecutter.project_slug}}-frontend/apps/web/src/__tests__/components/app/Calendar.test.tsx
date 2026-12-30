import { Calendar } from '@/components/app/Calendar'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const day = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

describe('Calendar', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2031-03-10T12:00:00Z'), toFake: ['Date'] }))
  afterEach(() => vi.useRealTimers())

  it('lays a month out from Monday, today said and what is picked pressed', async () => {
    const onPick = vi.fn()
    render(<Calendar from="2031-03-04" until="2031-03-06" opensOn="2031-03-04" onPick={onPick} />)

    // The first of March 2031 is a Saturday.
    expect(day('March 1, 2031').style.gridColumnStart).toBe('6')
    expect(day('March 2, 2031').style.gridColumnStart).toBe('')
    expect(screen.getAllByRole('button', { current: 'date' })).toEqual([day('March 10, 2031')])
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([day('March 4, 2031'), day('March 6, 2031')])
    expect(day('March 5, 2031').className).toContain('bg-primary/15')
    expect(day('March 4, 2031').className).not.toContain('bg-primary/15')
    expect(day('March 7, 2031').className).not.toContain('bg-primary/15')
    expect(day('March 3, 2031').className).not.toContain('bg-primary/15')
    expect(day('March 10, 2031').className).toContain('border-input')
    expect(day('March 11, 2031').className).not.toContain('border-input')
    expect(day('March 4, 2031').className).toContain('text-primary-foreground')
    expect(day('March 5, 2031').className).not.toContain('text-primary-foreground')
    expect(screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).map(({ textContent }) => textContent)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ])

    await userEvent.click(day('March 7, 2031'))
    expect(onPick).toHaveBeenCalledExactlyOnceWith('2031-03-07')
  })

  it('lays nothing between days while only the last is picked', () => {
    render(<Calendar from="" until="2031-03-06" opensOn="2031-03-06" onPick={vi.fn()} />)

    expect(day('March 5, 2031').className).not.toContain('bg-primary/15')
  })

  it('tells of each month turned to, and marks the days with something', async () => {
    const onMonth = vi.fn()
    render(
      <Calendar
        from=""
        until=""
        opensOn="2031-03-10"
        marked={['2031-02-28', '2031-03-04']}
        onMonth={onMonth}
        onPick={vi.fn()}
      />
    )
    expect(screen.getAllByRole('button', { name: /has some/ })).toEqual([day('March 4, 2031, has some')])

    const dot = (name: string) => day(name).querySelector('span')!.className
    expect(dot('March 4, 2031, has some')).toMatch(/bg-primary$/)
    expect(dot('March 5, 2031')).not.toContain('bg-primary')

    await userEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByText('February 2031')).toBeTruthy()
    expect(day('February 28, 2031, has some')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(onMonth.mock.calls).toEqual([['2031-02'], ['2031-03']])
  })

  it('keeps the mark to be seen on a day that is picked', () => {
    render(
      <Calendar from="2031-03-04" until="2031-03-04" opensOn="2031-03-04" marked={['2031-03-04']} onPick={vi.fn()} />
    )

    expect(day('March 4, 2031, has some').querySelector('span')!.className).toContain('bg-primary-foreground')
  })

  it('offers only the days there may be, and no month without one', () => {
    render(<Calendar from="" until="" opensOn="2031-03-10" min="2031-03-03" max="2031-03-10" onPick={vi.fn()} />)

    const open = screen.getAllByRole<HTMLButtonElement>('button').filter(({ disabled }) => !disabled)
    expect(open.map(({ textContent }) => textContent)).toEqual(['3', '4', '5', '6', '7', '8', '9', '10'])
  })
})
