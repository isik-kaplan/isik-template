import { useState } from 'react'

import { DayPicker } from '@/components/app/DayPicker'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const picked = vi.fn()
const daysWithSome = vi.fn(async (_month: string) => ['2031-03-04'])

function Picking({ from = '', until = from, marks = true }: { from?: string; until?: string; marks?: boolean }) {
  const [days, setDays] = useState([from, until])
  return (
    <>
      <DayPicker
        from={days[0]}
        until={days[1]}
        onPick={(first, last) => {
          picked(first, last)
          setDays([first, last])
        }}
        daysWithSome={marks ? daysWithSome : undefined}
      />
      <p>elsewhere</p>
    </>
  )
}

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const box = () => screen.getByRole('group', { name: 'Days' }).textContent
const isOpen = () => screen.queryByRole('dialog', { name: 'Pick a day' }) !== null
const closed = () => vi.waitFor(() => expect(isOpen()).toBe(false))
const both = (name: string) => screen.getAllByRole('button', { name }).map(({ title, ariaLabel }) => [title, ariaLabel])
const lit = () =>
  screen
    .getAllByRole('button', { expanded: undefined })
    .filter(({ className }) => className.includes('shadow-['))
    .map(({ textContent, ariaExpanded }) => [textContent, ariaExpanded])
const pickDay = (day: number) => press(new RegExp(`^March ${day}, 2031`))

describe('DayPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ now: new Date('2031-03-10T12:00:00Z'), toFake: ['Date'] })
  })
  afterEach(() => vi.useRealTimers())

  it('starts on any day, and takes one day in one press', async () => {
    render(<Picking />)
    expect(box()).toBe('Any day')

    expect(both('Add a last day')).toEqual([['Add a last day', 'Add a last day']])
    expect([screen.getByRole('button', { name: 'Any day' }).ariaExpanded, lit()]).toEqual(['false', []])
    await press('Any day')
    expect(screen.getByText('March 2031')).toBeTruthy()
    expect(screen.getByText('Pick a day')).toBeTruthy()
    // Nothing is picked, so there is nothing to go back from.
    expect(screen.getAllByRole('button', { name: 'Any day' })).toHaveLength(1)
    // Nothing has happened after today.
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'March 11, 2031' }).disabled).toBe(true)
    await pickDay(4)
    expect(picked).toHaveBeenCalledExactlyOnceWith('2031-03-04', '2031-03-04')
    await closed()
    expect(box()).toBe('Mar 4, 2031')
  })

  it('names today, and goes back to any day', async () => {
    render(<Picking from="2031-03-10" />)
    expect(box()).toBe('Today')
    await press('Today')
    await press('Any day')

    expect(picked).toHaveBeenCalledExactlyOnceWith('', '')
    await closed()
    expect(box()).toBe('Any day')
  })

  it('makes room for a last day with the plus, asking for it at once, and takes it away with the cross', async () => {
    render(<Picking from="2031-03-04" />)
    await press('Add a last day')
    expect(picked).toHaveBeenLastCalledWith('2031-03-04', '')
    expect([box(), isOpen()]).toEqual(['Mar 4, 2031Until', true])
    expect(screen.getByText('Pick the last day')).toBeTruthy()
    expect(lit()).toEqual([['Until', 'true']])
    expect(both('Back to one day')).toEqual([['Back to one day', 'Back to one day']])

    await pickDay(6)
    expect(picked).toHaveBeenLastCalledWith('2031-03-04', '2031-03-06')
    await closed()
    expect(box()).toBe('Mar 4, 2031Mar 6, 2031')

    await press('Back to one day')
    expect(picked).toHaveBeenLastCalledWith('2031-03-04', '2031-03-04')
    expect(box()).toBe('Mar 4, 2031')
  })

  it('asks for the first and then the last where there is neither yet', async () => {
    render(<Picking />)
    await press('Add a last day')
    expect(picked).not.toHaveBeenCalled()
    expect([box(), screen.queryByText('Pick the first day') !== null]).toEqual(['FromUntil', true])
    expect(lit()).toEqual([['From', 'true']])
    expect(screen.getByRole('button', { name: 'Until' }).ariaExpanded).toBe('false')

    await pickDay(3)
    expect(picked).toHaveBeenLastCalledWith('2031-03-03', '')
    expect(screen.getByText('Pick the last day')).toBeTruthy()
    await pickDay(3)
    expect(picked).toHaveBeenLastCalledWith('2031-03-03', '2031-03-03')
    await closed()
    expect(box()).toBe('Mar 3, 2031')
  })

  it('goes back to any day with the cross where no day was picked yet', async () => {
    render(<Picking />)
    await press('Add a last day')
    await press('Back to one day')

    expect(picked).not.toHaveBeenCalled()
    await closed()
    expect(box()).toBe('Any day')
  })

  it('takes the two either way round, and a last day alone', async () => {
    render(<Picking from="2031-03-05" until="2031-03-08" />)
    await press('Mar 8, 2031')
    await pickDay(2)
    expect(picked).toHaveBeenLastCalledWith('2031-03-02', '2031-03-05')

    await press('Mar 2, 2031')
    await pickDay(7)
    // Later than the last, which has to be picked again.
    expect(picked).toHaveBeenLastCalledWith('2031-03-07', '')
    await press('Any day')
    expect(box()).toBe('Any day')

    await press('Add a last day')
    await press('Until')
    await pickDay(9)
    expect(picked).toHaveBeenLastCalledWith('', '2031-03-09')
    await closed()
    expect(box()).toBe('FromMar 9, 2031')
    await press('Back to one day')
    expect(picked).toHaveBeenLastCalledWith('2031-03-09', '2031-03-09')
  })

  it('keeps a last day the new first one is not past', async () => {
    render(<Picking from="2031-03-05" until="2031-03-08" />)
    await press('Mar 5, 2031')
    await pickDay(8)

    expect(picked).toHaveBeenLastCalledWith('2031-03-08', '2031-03-08')
  })

  it('stays open from one of its own buttons to the next', async () => {
    render(<Picking from="2031-03-05" until="2031-03-08" />)
    await press('Mar 5, 2031')
    await press('Mar 8, 2031')
    await act(async () => {})

    expect([isOpen(), lit()]).toEqual([true, [['Mar 8, 2031', 'true']]])
  })

  it.each([
    ['2031-01-05', '2031-02-08', 'Jan 5, 2031', 'January 2031', '2031-01'],
    ['2031-01-05', '2031-02-08', 'Feb 8, 2031', 'February 2031', '2031-02'],
    ['2031-01-05', '', 'Until', 'January 2031', '2031-01'],
    ['', '2031-02-08', 'From', 'February 2031', '2031-02'],
  ])('opens from %j to %j at %s on %s', async (from, until, button, shown, month) => {
    render(<Picking from={from} until={until} />)
    await press(button)

    expect(screen.getByText(shown)).toBeTruthy()
    expect(daysWithSome).toHaveBeenCalledExactlyOnceWith(month)
  })

  it('closes with a second press, with Escape, and with a press elsewhere', async () => {
    render(<Picking from="2031-03-04" />)
    const first = () => press('Mar 4, 2031')
    await first()
    expect(screen.getByRole('button', { name: 'Mar 4, 2031' }).ariaExpanded).toBe('true')
    await first()
    await closed()
    await first()
    await userEvent.keyboard('{Escape}')
    await closed()
    await first()
    await userEvent.click(screen.getByText('elsewhere'))
    await closed()
    expect(picked).not.toHaveBeenCalled()
  })

  it('asks which days have something, for the month it shows and each turned to', async () => {
    render(<Picking from="2031-03-04" until="2031-03-08" />)
    await press('Mar 8, 2031')
    expect(await screen.findByRole('button', { name: 'March 4, 2031, has some' })).toBeTruthy()
    daysWithSome.mockRejectedValueOnce(new Error('down'))
    await press('Previous month')
    await act(async () => {})
    await press('Next month')
    await act(async () => {})

    expect(daysWithSome.mock.calls).toEqual([['2031-03'], ['2031-02'], ['2031-03']])
  })

  it('marks nothing where nobody says which have something', async () => {
    render(<Picking marks={false} />)
    await press('Any day')

    expect(isOpen()).toBe(true)
    expect(screen.queryByRole('button', { name: /has some/ })).toBeNull()
  })
})
