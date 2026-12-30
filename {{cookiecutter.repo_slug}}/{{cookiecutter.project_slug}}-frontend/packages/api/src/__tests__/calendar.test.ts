import { dayIn, daysOf, monthAfter, monthOf, weekdays, written } from '../calendar'
import { describe, expect, it, vi } from 'vitest'

describe('calendar', () => {
  it("says which day a moment is on, by the reader's own time zone", () => {
    const moment = new Date('2031-03-04T23:30:00Z')
    expect(dayIn('UTC', moment)).toBe('2031-03-04')
    expect(dayIn('Europe/Berlin', moment)).toBe('2031-03-05')
    expect(dayIn('America/New_York', new Date('2031-01-01T02:00:00Z'))).toBe('2030-12-31')
  })

  it('takes now for the moment when given none', () => {
    vi.useFakeTimers({ now: new Date('2031-03-04T12:00:00Z') })
    expect(dayIn('UTC')).toBe('2031-03-04')
    vi.useRealTimers()
  })

  it.each([
    ['2031-01', -1, '2030-12'],
    ['2030-12', 1, '2031-01'],
    ['2031-05', 0, '2031-05'],
    ['2031-05', 8, '2032-01'],
  ])('turns %s by %i to %s', (month, by, to) => {
    expect(monthAfter(month, by)).toBe(to)
  })

  it.each([
    // A Monday, a Sunday and a leap year.
    ['2024-01', 31, 0],
    ['2024-09', 30, 6],
    ['2024-02', 29, 3],
    ['2023-02', 28, 2],
  ])('knows the days of %s: %i, after %i of the month before', (month, count, before) => {
    const { days, before: leading } = daysOf(month)
    expect([days.length, leading]).toEqual([count, before])
    expect([days[0], days[days.length - 1]]).toEqual([`${month}-01`, `${month}-${count}`])
    expect(days.every((day) => monthOf(day) === month)).toBe(true)
  })

  it('writes a day as the language does, moved by no time zone', () => {
    expect(written('2031-03-04', 'en', { dateStyle: 'long' })).toBe('March 4, 2031')
    expect(written('2031-03-04', 'de', { dateStyle: 'long' })).toBe('4. M\u00e4rz 2031')
    expect(weekdays('en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  })
})
