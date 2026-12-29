import { ActivityTimeline } from '@/components/app-auth/ActivityTimeline'

import type { Translate } from '@/i18n/config'
import { type Activity, type ActivityPart, activityDetail, activityParts, activityTitle } from '@/lib/activity'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect } from 'vitest'

const t = ((key: string) => key) as unknown as Translate
const PARTS = Object.keys(activityParts(t)) as ActivityPart[]
const NOTHING_TO_SAY = 'auth:notificationSomethingChanged'

const flipped = fc.constantFrom([false, true], [true, false])
const changes = fc.option(
  fc.record(
    {
      primary: flipped,
      verified: flipped,
      approval: fc.constantFrom(['pending', 'approved'], ['approved', 'withdrawn'], ['approved', 'disabled']),
      first_name: fc.constant(['', 'Ada']),
      updated_at: fc.constant([1, 2]),
    },
    { requiredKeys: [] }
  ),
  { nil: null }
)
const event = fc.record({
  event_id: fc.nat(),
  part: fc.constantFrom(...PARTS, 'yours'),
  action: fc.constantFrom('insert', 'update', 'delete'),
  about: fc.option(fc.constantFrom('totp', 'webauthn', 'google', 'ada@example.test', 'curl/8'), { nil: null }),
  changes,
  support_by: fc.option(fc.constantFrom('Sam', 'Kim'), { nil: null }),
  event_created_at: fc
    .date({ min: new Date('2020-01-01'), max: new Date(), noInvalidDate: true })
    .map((date) => date.toISOString()),
}) as unknown as fc.Arbitrary<Activity>

describe('the activity log', () => {
  // Each part made, which every one of them may be, so none depends on being drawn.
  for (const part of PARTS)
    test.prop([event, fc.boolean()])(`has words for ${part}, and says which one it was`, (drawn, named) => {
      const changed = named ? { first_name: ['', 'Ada'], updated_at: [1, 2] } : { updated_at: [1, 2] }
      const each = { ...drawn, part, changes: part === 'user' ? changed : drawn.changes }
      expect(activityTitle({ ...each, action: 'insert' }, t)).not.toBe(NOTHING_TO_SAY)
      const detail = activityDetail({ ...each, action: 'update' }, t)
      if (part === 'user') expect(detail).toBe(named ? 'auth:profileDetailsFirstNameLabel' : null)
      else if (part === 'session') expect(detail).toBeTruthy()
      else if (each.about === null) expect(detail).toBeNull()
      else expect(detail).toBeTruthy()
    })

  test.prop([changes])('tells what changed about an address', (changed) => {
    const title = activityTitle({ part: 'email', action: 'update', changes: changed } as unknown as Activity, t)
    let expected = 'auth:activityEmailUpdate'
    if (changed?.verified?.[1]) expected = 'auth:activityEmailConfirmed'
    if (changed?.primary?.[1]) expected = 'auth:activityEmailPrimary'
    expect(title).toBe(expected)
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  for (const [approval, key] of [
    ['approved', 'Approved'],
    ['withdrawn', 'Withdrawn'],
    ['disabled', 'Update'],
  ])
    test.prop([event])(`tells an application ${approval} from another change`, (each) => {
      const changed = { ...each, part: 'application', action: 'update', changes: { approval: ['pending', approval] } }
      expect(activityTitle(changed as Activity, t)).toBe(`auth:activityApplication${key}`)
    })
{%- endif %}

  test.prop([fc.array(event, { maxLength: 6 })], {
    examples: [
      [
        [
          {
            event_id: 1,
            part: 'yours',
            action: 'insert',
            about: null,
            changes: null,
            support_by: 'Sam',
            event_created_at: '2020-01-01T00:00:00Z',
          } as unknown as Activity,
        ],
      ],
    ],
  })('draws every row once, in order, under the day it happened', (events) => {
    freshDom()
    const newestFirst = events.toSorted((a, b) => b.event_created_at.localeCompare(a.event_created_at))
    render(<ActivityTimeline events={newestFirst} />)
    const drawn = Array.from(document.querySelectorAll('time')).map((time) => time.dateTime)
    expect(drawn).toEqual(newestFirst.map((each) => each.event_created_at))
    const headings = screen.queryAllByRole('heading').map((heading) => heading.textContent)
    expect(new Set(headings).size).toBe(headings.length)
  })
})

describe('the days', () => {
  test.prop([fc.constantFrom([0, 'Today'], [1, 'Yesterday'])])(
    'are named while they are the latest two',
    ([ago, name]) => {
      freshDom()
      const at = new Date(Date.now() - (ago as number) * 86_400_000).toISOString()
      render(
        <ActivityTimeline
          events={[{ event_id: 1, part: 'user', action: 'insert', event_created_at: at } as Activity]}
        />
      )
      expect(screen.getByRole('heading').textContent).toBe(name)
    }
  )
})
