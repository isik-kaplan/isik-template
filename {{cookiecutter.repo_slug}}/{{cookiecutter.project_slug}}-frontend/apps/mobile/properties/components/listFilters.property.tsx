import { useState } from 'react'

import { Feed, type FeedRow, ListFilters } from '@/components'
import { Calendar } from '@/components/Calendar'

import { deviceTimeZone } from '@/lib/age'
import { ANY_DAY, type Days } from '@/lib/days'

import { dayIn, monthAfter, monthOf } from '@{{ cookiecutter.repo_slug }}/api'

import { fireEvent, render, screen } from '@testing-library/react-native'
import fc from 'fast-check'

const LAST = `${monthAfter(monthOf(dayIn(deviceTimeZone())), -1)}`
const TYPES = ['a', 'b', 'c']
const has = (testID: string) => screen.queryByTestId(testID) !== null
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))

/** The month before this one, all of whose days can be picked. */
const day = fc.integer({ min: 1, max: 28 }).map((number) => `${LAST}-${String(number).padStart(2, '0')}`)
const move = fc.oneof(
  fc.constantFrom('first', 'last', 'range', 'types', 'any-day', 'any-type', ...TYPES).map((name) => ({ name })),
  day.map((name) => ({ name: `calendar-${name}` }))
)

it('keeps its two ends in order and its types apart, whatever is pressed', async () => {
  let held = { days: ANY_DAY as Days, types: [] as string[] }
  function Held() {
    const [now, setNow] = useState(held)
    held = now
    return (
      <ListFilters
        testID="by"
        days={now.days}
        onDays={(days) => setNow({ ...now, days })}
        daysWithSome={async (month) => {
          if (now.types.length > 0) throw new Error('offline')
          return [`${month}-03`]
        }}
        options={TYPES.map((value) => ({ value, label: value }))}
        types={now.types}
        onTypes={(types) => setNow({ ...now, types })}
      />
    )
  }
  await fc.assert(
    fc.asyncProperty(fc.array(move, { minLength: 4, maxLength: 14 }), async (moves) => {
      held = { days: ANY_DAY, types: [] }
      const view = await render(<Held />)
      for (const { name } of moves) {
        if (name.startsWith('calendar-') && has('by-calendar') && !has(`by-${name}`))
          await press('by-calendar-previous')
        if (has(`by-${name}`)) await press(`by-${name}`)
        const { from, until } = held.days
        expect(until === '' || from <= until).toBe(true)
        expect(new Set(held.types).size).toBe(held.types.length)
        expect(has('by-days') && has('by-options')).toBe(false)
        if (from !== until) expect(has('by-last')).toBe(true)
      }
      await view.unmount()
    }),
    {
      examples: [
        // One day; a range from nothing; one made of a day, turned round, then back to one; each end changed.
        [['first', `calendar-${LAST}-10`, 'first', 'any-day'].map((name) => ({ name }))],
        [['range', `calendar-${LAST}-05`, `calendar-${LAST}-10`, 'last', 'last', 'types'].map((name) => ({ name }))],
        [['first', `calendar-${LAST}-10`, 'range', `calendar-${LAST}-05`, 'range'].map((name) => ({ name }))],
        [
          ['range', 'last', `calendar-${LAST}-10`, 'first', `calendar-${LAST}-12`, 'range', 'types', 'a', 'b', 'a']
            .concat(['any-type', 'types', 'range', 'range'])
            .map((name) => ({ name })),
        ],
        [['range', 'last', `calendar-${LAST}-10`, 'first', 'first', 'range'].map((name) => ({ name }))],
        [['types', 'a', 'first'].map((name) => ({ name }))],
        // The first end moved while the last stays.
        [
          ['range', `calendar-${LAST}-05`, `calendar-${LAST}-10`, 'first', `calendar-${LAST}-07`].map((name) => ({
            name,
          })),
        ],
      ],
    }
  )
})

it('names today', async () => {
  const today = dayIn(deviceTimeZone())
  await render(
    <ListFilters
      testID="by"
      days={% raw %}{{ from: today, until: today }}{% endraw %}
      onDays={() => undefined}
      daysWithSome={async () => []}
      options={[]}
      types={[]}
      onTypes={() => undefined}
    />
  )
  expect(screen.getByTestId('by-first-day').props.children).toBe('Today')
})

it('turns to later months up to this one', async () => {
  await render(
    <ListFilters
      testID="by"
      days={% raw %}{{ from: `${LAST}-01`, until: `${LAST}-03` }}{% endraw %}
      onDays={() => undefined}
      daysWithSome={async () => []}
      options={[]}
      types={[]}
      onTypes={() => undefined}
    />
  )
  await press('by-first')
  await press('by-calendar-next')
  expect(screen.getByTestId('by-calendar-next').props.accessibilityState?.disabled).toBe(true)
})

it('offers no day still to come', async () => {
  // A set day: on the last of a month, no day of it is still to come.
  jest.useFakeTimers({
    now: new Date('2026-06-15T12:00:00Z'),
    doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'setTimeout'],
  })
  try {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 30 }), async (number) => {
        const picked = `2026-06-${String(number).padStart(2, '0')}`
        const onPick = jest.fn()
        const view = await render(
          <Calendar
            testID="c"
            from=""
            until=""
            opensOn="2026-06-15"
            marked={[]}
            onMonth={() => undefined}
            onPick={onPick}
          />
        )
        await press(`c-${picked}`)
        expect(onPick.mock.calls).toEqual(number > 15 ? [] : [[picked]])
        await view.unmount()
      }),
      { examples: [[15], [16]] }
    )
  } finally {
    jest.useRealTimers()
  }
})

const NOW = Date.now()
const row = fc.record({
  id: fc.uuid(),
  at: fc.integer({ min: 0, max: 500 }).map((hours) => new Date(NOW - hours * 3_600_000).toISOString()),
  title: fc.string({ minLength: 1 }),
  isNew: fc.boolean(),
})
const rows = fc
  .uniqueArray(row, { selector: ({ id }) => id, maxLength: 8 })
  .map((all) => all.sort((a, b) => b.at.localeCompare(a.at)))
const listed = () => screen.queryAllByTestId(/^feed-title-/).map(({ props }) => props.testID.slice(11))

it('holds each row once, whatever is folded or opened, and tells of a press', async () => {
  await fc.assert(
    fc.asyncProperty(rows, fc.boolean(), fc.boolean(), async (all, open, older) => {
      const pressed: string[] = []
      const given: FeedRow[] = all.map((each) => ({ ...each, onPress: () => pressed.push(each.id) }))
      const view = await render(<Feed testID="feed" rows={given} open={open} older={older} />)
      for (;;) {
        const [folded] = screen.queryAllByTestId(/^feed-unfold-/)
        if (!folded) break
        await fireEvent.press(folded)
      }
      expect(listed().sort()).toEqual(all.map(({ id }) => id).sort())
      if (all.length > 0) {
        const last = screen.getAllByTestId(/^feed-press-/).at(-1)!
        await fireEvent.press(last)
        expect(pressed).toEqual([last.props.testID.slice(11)])
      }
      const [, second] = screen.queryAllByTestId(/^feed-day-/)
      const before = listed().length
      if (second) await fireEvent.press(second)
      expect(listed().length < before).toBe(!!second && !open)
      await view.unmount()
    })
  )
})
