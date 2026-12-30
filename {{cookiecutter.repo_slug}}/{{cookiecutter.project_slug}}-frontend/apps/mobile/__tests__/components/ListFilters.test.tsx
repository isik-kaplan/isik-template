import { useState } from 'react'

import { ListFilters } from '@/components'

import { ANY_DAY, type Days } from '@/lib/days'
import { look, themeOf } from '@/theme'

import { act, fireEvent, render, screen, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')
jest.useFakeTimers({ now: new Date('2026-12-29T12:00:00Z') })

const onDays = jest.fn()
const onTypes = jest.fn()
const daysWithSome = jest.fn()
const OPTIONS = [
  { value: 'a', label: 'First', count: 3 },
  { value: 'b', label: 'Second' },
]

function Held({ days: first = ANY_DAY, types: some = [] }: { days?: Days; types?: string[] }) {
  const [days, setDays] = useState(first)
  const [types, setTypes] = useState(some)
  return (
    <ListFilters
      testID="by"
      days={days}
      onDays={(to) => {
        onDays(to)
        setDays(to)
      }}
      daysWithSome={daysWithSome}
      options={OPTIONS}
      types={types}
      onTypes={(to) => {
        onTypes(to)
        setTypes(to)
      }}
    />
  )
}

const said = (testID: string) => screen.queryByTestId(testID)?.props.children
const has = (testID: string) => screen.queryByTestId(testID) !== null
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
const expanded = (testID: string) => screen.getByTestId(testID).props.accessibilityState.expanded
const pick = (day: string) => press(`by-calendar-${day}`)

beforeEach(() => {
  jest.clearAllMocks()
  daysWithSome.mockResolvedValue(['2026-12-10'])
})

it('starts closed, on any day and all types', async () => {
  await render(<Held />)
  expect([said('by-first-day'), said('by-types-chosen')]).toEqual(['Any day', 'All types'])
  expect([has('by-last'), has('by-days'), has('by-options')]).toEqual([false, false, false])
  expect(daysWithSome).not.toHaveBeenCalled()
  expect(screen.getByTestId('by').props.style).toEqual(look.filters())
  expect(screen.getByTestId('by-dates').props.style).toEqual(look.filterBox(LIGHT, false))
  expect(screen.getByTestId('by-types').props.style).toEqual([look.filterBox(LIGHT, false), look.filterTypes()])
  expect(['by-first', 'by-types'].map(expanded)).toEqual([false, false])
  expect(within(screen.getByTestId('by-range')).getByText('+')).toBeTruthy()
  expect(within(screen.getByTestId('by-types')).getByText('\u25be')).toBeTruthy()
})

it('takes one day from the calendar, and any day again', async () => {
  await render(<Held />)
  await press('by-first')
  expect([said('by-hint'), has('by-days')]).toEqual(['Pick a day', true])
  expect(daysWithSome).toHaveBeenCalledWith('2026-12')
  expect([has('by-calendar-2026-12-10-has'), has('by-calendar-2026-12-11-has')]).toEqual([true, false])
  expect(has('by-any-day')).toBe(false)
  await pick('2026-12-10')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-10', until: '2026-12-10' })
  expect([said('by-first-day'), has('by-days')]).toEqual(['Dec 10', false])

  await press('by-first')
  await press('by-any-day')
  expect(onDays).toHaveBeenLastCalledWith(ANY_DAY)
  expect([said('by-first-day'), has('by-days')]).toEqual(['Any day', false])
})

it('closes at a second press, and names today', async () => {
  await render(<Held days={% raw %}{{ from: '2026-12-29', until: '2026-12-29' }}{% endraw %} />)
  expect(said('by-first-day')).toBe('Today')
  await press('by-first')
  expect(screen.getByTestId('by-first').props.accessibilityState).toEqual({ expanded: true })
  expect(screen.getByTestId('by-first').props.style).toEqual(look.filterPart(LIGHT, true))
  await press('by-first')
  expect(has('by-days')).toBe(false)
  expect(screen.getByTestId('by-first').props.style).toEqual(look.filterPart(LIGHT, false))
})

it('takes a range from nothing: the first day, then the last', async () => {
  await render(<Held />)
  expect(screen.getByTestId('by-range').props.accessibilityLabel).toBe('Add a last day')
  await press('by-range')
  expect([said('by-first-day'), said('by-last-day'), said('by-hint')]).toEqual(['From', 'Until', 'Pick the first day'])
  expect(onDays).not.toHaveBeenCalled()
  await pick('2026-12-05')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-05', until: '' })
  expect(said('by-hint')).toBe('Pick the last day')
  expect(within(screen.getByTestId('by-any-day')).getByText('Any day')).toBeTruthy()
  await pick('2026-12-10')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-05', until: '2026-12-10' })
  expect([said('by-first-day'), said('by-last-day'), has('by-days')]).toEqual(['Dec 5', 'Dec 10', false])
  expect(within(screen.getByTestId('by-range')).getByText('\u00d7')).toBeTruthy()
})

it('is one day again when both ends are the same', async () => {
  await render(<Held />)
  await press('by-range')
  await pick('2026-12-05')
  await pick('2026-12-05')
  expect([said('by-first-day'), has('by-last')]).toEqual(['Dec 5', false])
})

it('goes from one day to a range and back', async () => {
  await render(<Held days={% raw %}{{ from: '2026-12-10', until: '2026-12-10' }}{% endraw %} />)
  await press('by-range')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-10', until: '' })
  expect(['by-first', 'by-last'].map(expanded)).toEqual([false, true])
  expect(screen.getByTestId('by-last').props.style).toEqual(look.filterPart(LIGHT, true))
  // An earlier day turns them round.
  await pick('2026-12-05')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-05', until: '2026-12-10' })
  expect(screen.getByTestId('by-range').props.accessibilityLabel).toBe('Back to one day')
  expect(expanded('by-last')).toBe(false)
  expect(screen.getByTestId('by-last').props.style).toEqual(look.filterPart(LIGHT, false))
  // Closes what was open for the day that goes.
  await press('by-last')
  await press('by-range')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-05', until: '2026-12-05' })
  expect([has('by-last'), has('by-days')]).toEqual([false, false])
})

it('changes either end of a range, dropping a last day before the first', async () => {
  await render(<Held days={% raw %}{{ from: '2026-12-05', until: '2026-12-10' }}{% endraw %} />)
  await press('by-first')
  await pick('2026-12-07')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-07', until: '2026-12-10' })
  await press('by-first')
  await pick('2026-12-10')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-10', until: '2026-12-10' })
})

it('drops a last day that comes before the first picked', async () => {
  await render(<Held days={% raw %}{{ from: '2026-12-05', until: '2026-12-10' }}{% endraw %} />)
  await press('by-first')
  await pick('2026-12-12')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-12-12', until: '' })
})

it('takes a last day alone', async () => {
  await render(<Held days={% raw %}{{ from: '', until: '2026-11-10' }}{% endraw %} />)
  expect([said('by-first-day'), said('by-last-day')]).toEqual(['From', 'Nov 10'])
  await press('by-last')
  expect(daysWithSome).toHaveBeenLastCalledWith('2026-11')
  await pick('2026-11-08')
  expect(onDays).toHaveBeenLastCalledWith({ from: '', until: '2026-11-08' })
})

it('goes back to one day from a last day alone', async () => {
  await render(<Held days={% raw %}{{ from: '', until: '2026-11-10' }}{% endraw %} />)
  await press('by-first')
  expect(daysWithSome).toHaveBeenLastCalledWith('2026-11')
  expect(has('by-calendar-2026-11-10')).toBe(true)
  await press('by-range')
  expect(onDays).toHaveBeenLastCalledWith({ from: '2026-11-10', until: '2026-11-10' })
})

it('opens each end on its own month, marks the month turned to, and none that cannot be read', async () => {
  await render(<Held days={% raw %}{{ from: '2026-10-05', until: '2026-12-10' }}{% endraw %} />)
  await press('by-first')
  expect(has('by-calendar-2026-10-05')).toBe(true)
  expect(daysWithSome).toHaveBeenLastCalledWith('2026-10')
  await press('by-last')
  expect(daysWithSome).toHaveBeenLastCalledWith('2026-12')
  expect(has('by-calendar-2026-12-10-has')).toBe(true)
  daysWithSome.mockRejectedValueOnce(new Error('offline'))
  await press('by-calendar-previous')
  await act(async () => undefined)
  expect(daysWithSome).toHaveBeenLastCalledWith('2026-11')
  expect(screen.queryAllByTestId(/-has$/)).toEqual([])
})

it('turns types on and off, says how many, and goes back to all', async () => {
  await render(<Held />)
  await press('by-types')
  expect([said('by-a-count'), has('by-b-count'), has('by-a-tick'), expanded('by-types')]).toEqual([
    3,
    false,
    false,
    true,
  ])
  expect(has('by-any-type')).toBe(false)
  expect(screen.getByTestId('by-types').props.style).toEqual([look.filterBox(LIGHT, true), look.filterTypes()])
  await press('by-a')
  expect(onTypes).toHaveBeenLastCalledWith(['a'])
  expect(said('by-types-chosen')).toBe('First')
  expect(screen.getByTestId('by-types').props.accessibilityLabel).toBe('Type: First')
  expect(screen.getByTestId('by-a').props.accessibilityState).toEqual({ checked: true })
  expect([has('by-a-tick'), has('by-b-tick')]).toEqual([true, false])
  expect(within(screen.getByTestId('by-any-type')).getByText('All types')).toBeTruthy()
  await press('by-b')
  expect(onTypes).toHaveBeenLastCalledWith(['a', 'b'])
  expect(said('by-types-chosen')).toBe('2 types')
  await press('by-a')
  expect(onTypes).toHaveBeenLastCalledWith(['b'])
  await press('by-any-type')
  expect(onTypes).toHaveBeenLastCalledWith([])
  await press('by-types')
  expect(has('by-options')).toBe(false)
})
