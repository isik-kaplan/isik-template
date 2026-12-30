import { Feed, type FeedRow } from '@/components'

import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { Text } from 'react-native'

const LIGHT = themeOf('light')
jest.useFakeTimers({ now: new Date('2026-12-29T12:00:00Z') })

const row = (id: string, at: string, more: Partial<FeedRow> = {}): FeedRow => ({
  id,
  at,
  title: `Title ${id}`,
  more: <Text testID={`more-${id}`}>More</Text>,
  ...more,
})
const DAYS = [
  row('a', '2026-12-29T10:42:00Z'),
  row('b', '2026-12-29T09:00:00Z'),
  row('c', '2026-12-28T18:20:00Z'),
  row('d', '2026-12-22T10:00:00Z'),
  row('e', '2026-12-22T09:00:00Z'),
  row('f', '2026-12-22T08:00:00Z'),
  row('g', '2025-12-20T08:00:00Z'),
]
const draw = (rows: FeedRow[], more: { open?: boolean; older?: boolean } = {}) => (
  <Feed testID="feed" rows={rows} open={more.open ?? false} older={more.older ?? false} />
)
const said = (testID: string) => screen.queryByTestId(testID)?.props.children
const has = (testID: string) => screen.queryByTestId(testID) !== null
const listed = () => screen.queryAllByTestId(/^feed-title-/).map(({ props }) => props.testID.slice(11))
const labels = () => screen.queryAllByTestId(/^feed-label-/).map(({ props }) => props.children)

it('shows the newest day in full, the one before it a line each, and the earlier ones folded to one', async () => {
  await render(draw(DAYS))
  expect(labels()).toEqual(['Today', 'Yesterday', 'December 22', 'December 20, 2025'])
  expect(screen.getAllByTestId(/^feed-count-/).map(({ props }) => props.children)).toEqual([2, 1, 3, 1])
  expect(listed()).toEqual(['a', 'b', 'c'])
  expect(['a', 'b', 'c'].map((id) => has(`more-${id}`))).toEqual([true, true, false])
  expect(said('feed-folded-2026-12-22')).toBe('Title d, and 2 more')
  expect(said('feed-folded-2025-12-20')).toBe('Title g')
  expect(within(screen.getByTestId('feed-unfold-2025-12-20')).getByText('\u203a')).toBeTruthy()
  expect(said('feed-time-a')).toBe(
    new Intl.DateTimeFormat('en', { timeStyle: 'short' }).format(new Date('2026-12-29T10:42:00Z'))
  )
  expect(screen.getByTestId('feed-title-a').props.style).toEqual(look.feedTitle(LIGHT, true, false))
  expect(screen.getByTestId('feed-title-c').props.style).toEqual(look.feedTitle(LIGHT, false, false))
  expect(screen.getByTestId('feed-title-a').props.numberOfLines).toBeUndefined()
  expect(screen.getByTestId('feed-title-c').props.numberOfLines).toBe(1)
})

it('opens and folds a day, by its heading or its line, but never the first', async () => {
  await render(draw(DAYS))
  await fireEvent.press(screen.getByTestId('feed-unfold-2026-12-22'))
  expect(listed()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  expect(has('feed-folded-2026-12-22')).toBe(false)
  await fireEvent.press(screen.getByTestId('feed-day-2026-12-22'))
  await fireEvent.press(screen.getByTestId('feed-day-2026-12-28'))
  expect(listed()).toEqual(['a', 'b'])
  await fireEvent.press(screen.getByTestId('feed-day-2025-12-20'))
  expect(listed()).toEqual(['a', 'b', 'g'])
  const state = (day: string) => screen.getByTestId(`feed-day-${day}`).props.accessibilityState
  expect(state('2026-12-29')).toEqual({ expanded: true, disabled: true })
  expect(state('2025-12-20')).toEqual({ expanded: true, disabled: false })
  expect(state('2026-12-22')).toEqual({ expanded: false, disabled: false })
  await fireEvent.press(screen.getByTestId('feed-day-2026-12-29'))
  expect(listed()).toEqual(['a', 'b', 'g'])
})

it('opens a line to all it says, and closes it, but keeps open what stands in full', async () => {
  const pressed = jest.fn()
  await render(draw([{ ...DAYS[0], onPress: pressed }, ...DAYS.slice(1)]))
  await fireEvent.press(screen.getByTestId('feed-press-c'))
  expect(has('more-c')).toBe(true)
  expect(screen.getByTestId('feed-press-c').props.accessibilityState).toEqual({ expanded: true })
  await fireEvent.press(screen.getByTestId('feed-press-c'))
  expect(has('more-c')).toBe(false)
  await fireEvent.press(screen.getByTestId('feed-press-a'))
  expect(has('more-a')).toBe(true)
  expect(pressed).toHaveBeenCalledTimes(1)
})

it('has the new ones on top whatever their day, and leaves one there once it is read', async () => {
  const rows = (isNew: boolean) => DAYS.map((each) => (each.id === 'e' ? { ...each, isNew } : each))
  const view = await render(draw(rows(true)))
  expect(labels()).toEqual(['New', 'Today', 'Yesterday', 'December 22', 'December 20, 2025'])
  expect(listed()).toEqual(['e', 'a', 'b'])
  expect([has('more-e'), has('more-a')]).toEqual([true, false])
  expect([said('feed-count-new'), said('feed-count-2026-12-22')]).toEqual([1, 2])
  expect(screen.getByTestId('feed-title-e').props.style).toEqual(look.feedTitle(LIGHT, true, true))

  await view.rerender(draw(rows(false)))
  expect(listed()).toEqual(['e', 'a', 'b'])
  expect(screen.getByTestId('feed-title-e').props.style).toEqual(look.feedTitle(LIGHT, true, false))
})

it('has every day open and nothing in full where it is narrowed, the new ones in their day', async () => {
  await render(draw([{ ...DAYS[0], isNew: true }, ...DAYS.slice(1)], { open: true }))
  expect(labels()).toEqual(['Today', 'Yesterday', 'December 22', 'December 20, 2025'])
  expect(listed()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  expect(screen.queryAllByTestId(/^more-/)).toEqual([])
  expect(screen.getByTestId('feed-title-a').props.style).toEqual(look.feedTitle(LIGHT, false, true))
  await fireEvent.press(screen.getByTestId('feed-day-2026-12-22'))
  expect(listed()).toHaveLength(7)
  await fireEvent.press(screen.getByTestId('feed-press-a'))
  expect(has('more-a')).toBe(true)
})

it('gives no number for the last day while there may be more of it', async () => {
  await render(draw(DAYS.slice(0, 6), { older: true }))
  expect(has('feed-count-2026-12-28')).toBe(true)
  expect(has('feed-count-2026-12-22')).toBe(false)
  expect(said('feed-folded-2026-12-22')).toBe('Title d')
})

it('shows a note on a line that is not open too', async () => {
  await render(draw([DAYS[0], { ...DAYS[2], note: <Text testID="note">Waiting</Text> }]))
  expect([has('more-c'), has('note')]).toEqual([false, true])
})

it('lays its days along lines', async () => {
  await render(draw(DAYS))
  expect(screen.getByTestId('feed').props.style).toEqual(look.feed())
  expect(screen.getByTestId('feed-section-2026-12-29').props.style).toEqual(look.feedSection())
  expect(screen.getByTestId('feed-day-2026-12-29').props.style).toEqual(look.feedDay())
  expect(screen.getByTestId('feed-a').props.style).toEqual(look.feedRow(true))
  expect(screen.getByTestId('feed-c').props.style).toEqual(look.feedRow(false))
})
