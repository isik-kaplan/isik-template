import { Calendar } from '@/components/Calendar'

import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')
jest.useFakeTimers({ now: new Date('2026-12-29T12:00:00Z') })

const onMonth = jest.fn()
const onPick = jest.fn()
const draw = (more: Partial<Parameters<typeof Calendar>[0]> = {}) =>
  render(
    <Calendar
      testID="c"
      from="2026-12-05"
      until="2026-12-10"
      opensOn="2026-12-05"
      marked={['2026-12-05', '2026-12-07']}
      onMonth={onMonth}
      onPick={onPick}
      {...more}
    />
  )
const day = (on: string) => screen.getByTestId(`c-${on}`)
const PLAIN = { edge: false, inside: false, today: false, off: false }

beforeEach(() => jest.clearAllMocks())

it('shows a month with what is picked, what is marked, today and what is still to come', async () => {
  await draw()
  expect(screen.getByTestId('c-month').props.children).toBe('December 2026')
  expect(screen.getAllByTestId(/^c-2026-12-\d\d$/)).toHaveLength(31)
  // The month begins on a Tuesday.
  expect(screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).map(({ props }) => props.children)[0]).toBe('Mon')
  expect(screen.getAllByTestId('c-blank')).toHaveLength(1)
  expect(within(day('2026-12-07')).getByText('7')).toBeTruthy()
  const looks = (on: string, more: object) =>
    expect(day(on).props.style).toEqual([look.calendarDay(), look.calendarDayIn(LIGHT, { ...PLAIN, ...more })])
  looks('2026-12-04', {})
  looks('2026-12-05', { edge: true })
  looks('2026-12-06', { inside: true })
  looks('2026-12-10', { edge: true })
  looks('2026-12-11', {})
  looks('2026-12-29', { today: true })
  looks('2026-12-30', { off: true })
  expect(day('2026-12-05').props.accessibilityState).toEqual({ selected: true, disabled: false })
  expect(day('2026-12-30').props.accessibilityState).toEqual({ selected: false, disabled: true })
  expect(day('2026-12-07').props.accessibilityLabel).toBe('December 7, 2026, has some')
  expect(day('2026-12-08').props.accessibilityLabel).toBe('December 8, 2026')
  expect(screen.getByTestId('c-2026-12-07-has').props.style).toEqual(look.calendarDot(LIGHT, true, false))
  expect(screen.getByTestId('c-2026-12-05-has').props.style).toEqual(look.calendarDot(LIGHT, true, true))
})

it('has nothing between the ends while there is no first day', async () => {
  await draw({ from: '' })
  expect(day('2026-12-06').props.style).toEqual([look.calendarDay(), look.calendarDayIn(LIGHT, PLAIN)])
})

it('tells of the day pressed, unless it is still to come', async () => {
  await draw()
  await fireEvent.press(day('2026-12-08'))
  await fireEvent.press(day('2026-12-29'))
  await fireEvent.press(day('2026-12-30'))
  expect(onPick.mock.calls).toEqual([['2026-12-08'], ['2026-12-29']])
})

it('turns to other months, up to this one', async () => {
  await draw()
  const next = () => screen.getByTestId('c-next')
  expect(next().props.accessibilityLabel).toBe('Next month')
  expect(within(next()).getByText('\u2192')).toBeTruthy()
  expect(screen.getByTestId('c-previous').props.accessibilityLabel).toBe('Previous month')
  expect(within(screen.getByTestId('c-previous')).getByText('\u2190')).toBeTruthy()
  expect(next().props.style).toEqual(look.calendarTurn(true))
  await fireEvent.press(next())
  expect(onMonth).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByTestId('c-previous'))
  expect(onMonth).toHaveBeenLastCalledWith('2026-11')
  expect(screen.getByTestId('c-month').props.children).toBe('November 2026')
  expect(next().props.style).toEqual(look.calendarTurn(false))
  await fireEvent.press(next())
  expect(onMonth).toHaveBeenLastCalledWith('2026-12')
})
