import NotificationSettings from '@/app/(authenticated)/profile/notification-settings'
import Settings from '@/app/(authenticated)/profile/settings'

import { type Drawn, held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const settle = () => new Promise((done) => setTimeout(done, 0))

const channelState = fc.record({
  enabled: fc.boolean(),
  may_change: fc.boolean(),
  forced: fc.boolean(),
  forced_reason: fc.constantFrom('', 'Policy'),
})
const kind = fc.record({
  kind: fc.stringMatching(/^[a-z]{2,8}$/),
  label: fc.option(fc.constantFrom('Replies', 'Digest'), { nil: null }),
  description: fc.constantFrom('', 'Now and then.'),
  channels: fc.dictionary(fc.constantFrom('inbox', 'email', 'push', 'sms', 'chat', 'webhook'), channelState, {
    minKeys: 1,
  }),
})
const kinds = fc.uniqueArray(kind, { selector: (each) => each.kind, maxLength: 4 })

const RANK = ['inbox', 'email', 'push']
const offered = (each: Drawn<typeof kind>) =>
  Object.entries(each.channels)
    .filter(([, state]) => state.may_change || state.forced)
    .map(([channel]) => channel)
    .sort((a, b) => (RANK.indexOf(a) + 1 || 4) - (RANK.indexOf(b) + 1 || 4) || a.localeCompare(b))

describe('the notification settings screen', () => {
  it('shows each kind with a channel to decide, its channels in reading order, and turns one as chosen once saved', async () => {
    await fc.assert(
      fc.asyncProperty(kinds, fc.nat(), fc.boolean(), async (drawn, pick, kept) => {
        const calls = serve((call) => (call.method === 'POST' ? json(kept ? 200 : 503, {}) : json(200, drawn)))
        const view = await render(<NotificationSettings />)
        const shown = drawn.filter((each) => offered(each).length > 0)
        await waitFor(() =>
          expect(Boolean(screen.queryByTestId('notification-settings-empty'))).toBe(shown.length === 0)
        )

        for (const each of shown) {
          expect(screen.getByTestId(`kind-label-${each.kind}`).props.children).toBe(each.label ?? each.kind)
          expect(
            screen.getAllByTestId(new RegExp(`^kind-${each.kind}-\\w+-row$`)).map((row) => row.props.testID)
          ).toEqual(offered(each).map((channel) => `kind-${each.kind}-${channel}-row`))
        }
        const open = shown.flatMap((each) =>
          offered(each)
            .filter((channel) => !each.channels[channel].forced)
            .map((channel) => ({ each, channel }))
        )
        if (open.length) {
          const { each, channel } = open[pick % open.length]
          const was = each.channels[channel].enabled
          await fireEvent(screen.getByTestId(`kind-${each.kind}-${channel}`), 'valueChange', !was)
          expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
            kind: each.kind,
            enabled: !was,
            channel,
          })
          expect(screen.getByTestId(`kind-${each.kind}-${channel}`).props.value).toBe(kept ? !was : was)
          expect(Boolean(screen.queryByTestId('notification-settings-error'))).toBe(!kept)
        }
        await view.unmount()
      }),
      // Unnamed, described, staff-decided with and without a reason, and one nobody decides, whatever the seed draws.
      {
        examples: [
          [[], 0, true],
          ...[true, false].map(
            (kept) =>
              [
                [
                  {
                    kind: 'reply',
                    label: null,
                    description: 'Now and then.',
                    channels: {
                      sms: { enabled: true, may_change: true, forced: false, forced_reason: '' },
                      chat: { enabled: false, may_change: true, forced: false, forced_reason: '' },
                      inbox: { enabled: true, may_change: false, forced: true, forced_reason: 'Policy' },
                      email: { enabled: true, may_change: false, forced: true, forced_reason: '' },
                      webhook: { enabled: true, may_change: false, forced: false, forced_reason: '' },
                    },
                  },
                ],
                0,
                kept,
              ] as [Drawn<typeof kinds>, number, boolean]
          ),
        ],
      }
    )
  })

  it('shows nothing when the kinds cannot be read, and nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('unread', 'read late', 'choice late'), async (when) => {
        const answer = held<Response>()
        const one = {
          kind: 'reply',
          label: null,
          description: '',
          channels: { inbox: { enabled: true, may_change: true, forced: false, forced_reason: '' } },
        }
        const calls = serve((call) => {
          if (when === 'unread') return json(503, {})
          return when === 'read late' || call.method === 'POST' ? answer.promise : json(200, [one])
        })
        const view = await render(<NotificationSettings />)
        if (when === 'unread') {
          await waitFor(() => expect(screen.getByTestId('notification-settings-empty')).toBeTruthy())
        }
        if (when === 'choice late') {
          await waitFor(() => expect(screen.getByTestId('kind-reply-inbox')).toBeTruthy())
          // Not awaited: the choice stays out until the screen has gone.
          fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)
          await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
        }
        await view.unmount()
        answer.release(json(503, {}))
        await settle()
        expect(screen.queryByTestId('notification-settings-error')).toBeNull()
      })
    )
  })
})

const common = {
  label: fc.option(fc.constantFrom('Quota', 'Mode'), { nil: null }),
  description: fc.constantFrom('', 'What it does.'),
  origin: fc.constantFrom('own', 'forced', 'feature_missing', 'limited'),
  forced_reason: fc.constantFrom('', 'Policy'),
  may_change: fc.boolean(),
}
const setting = fc.oneof(
  fc.record({ ...common, type: fc.constant('int'), value: fc.integer({ min: 0, max: 99 }) }),
  fc.record({
    ...common,
    type: fc.constant('int_or_null'),
    value: fc.option(fc.integer({ min: 0, max: 99 }), { nil: null }),
    null_label: fc.constant('No limit'),
  }),
  fc.record({ ...common, type: fc.constant('float'), value: fc.constantFrom(0.5, 2) }),
  fc.record({ ...common, type: fc.constant('str'), value: fc.constantFrom('hi', 'there') }),
  fc.record({ ...common, type: fc.constant('bool'), value: fc.boolean() }),
  fc.record({
    ...common,
    type: fc.constant('bool_or_null'),
    value: fc.option(fc.boolean(), { nil: null }),
    null_label: fc.constant('Default'),
  }),
  fc.record({
    ...common,
    type: fc.constant('str'),
    value: fc.constantFrom('a', 'b'),
    choices: fc.constant([
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta' },
    ]),
  })
)
type Drawn_Setting = Drawn<typeof setting> & { name: string }

const settings = fc
  .array(setting, { maxLength: 4 })
  .map((drawn) => drawn.map((each, at) => ({ ...each, name: `s${at}` }) as Drawn_Setting))

const feature = fc.record({
  label: fc.option(fc.constant('Pro'), { nil: null }),
  held: fc.boolean(),
  grants: fc.array(
    fc.record({
      expires_at: fc.option(fc.constantFrom('2027-01-01T00:00:00Z', '2027-06-01T00:00:00Z'), { nil: null }),
    }),
    { maxLength: 2 }
  ),
})
const features = fc
  .array(feature, { maxLength: 3 })
  .map((drawn) => drawn.map((each, at) => ({ ...each, name: `f${at}` })))

const plain = (type: string, value: unknown) =>
  ({
    name: 's0',
    label: null,
    description: '',
    origin: 'own',
    forced_reason: '',
    may_change: true,
    type,
    value,
  }) as Drawn_Setting

const ANSWERS = ['saved', 'refused value', 'refused detail', 'unreachable', 'changed elsewhere'] as const

const WHY: Record<string, string | null> = {
  own: null,
  feature_missing: "Needs a feature you don't have.",
  limited: 'Kept lower than you chose until you have the feature that allows more.',
}

/** Does to a setting what a person would to change it: the value it then sends, or none when nothing is offered. */
async function act(each: Drawn_Setting, blank: boolean): Promise<{ sent: unknown } | null> {
  const id = `setting-${each.name}`
  if ('choices' in each || each.type === 'bool_or_null') {
    const options = 'choices' in each ? each.choices.map((choice) => choice.value) : [true, false, null]
    const next = options.find((option) => option !== each.value)
    await fireEvent.press(screen.getByTestId(`${id}-${String(next)}`))
    return each.may_change ? { sent: next } : null
  }
  if (each.type === 'bool') {
    // A switch that is off-limits can't be flipped at all.
    expect(screen.getByTestId(id).props.disabled).toBe(!each.may_change)
    if (!each.may_change) return null
    await fireEvent(screen.getByTestId(id), 'valueChange', !each.value)
    return { sent: !each.value }
  }
  if (each.value === null) {
    if (!each.may_change) return null
    // Typed and taken back, which sends nothing.
    await fireEvent.changeText(screen.getByTestId(id), '5')
    await fireEvent.press(screen.getByTestId(`${id}-clear`))
  }
  if ('null_label' in each && each.value !== null && each.may_change) {
    await fireEvent.press(screen.getByTestId(`${id}-clear`))
    return { sent: null }
  }
  if (!each.may_change) return null
  // Another than it has, or there would be nothing to save.
  const other = each.value === 7 ? 8 : 7
  const typed = (blank && ' ') || (each.type === 'str' ? 'new' : String(other))
  await fireEvent.changeText(screen.getByTestId(id), typed)
  await fireEvent.press(screen.getByTestId(`${id}-save`))
  // Nothing typed is None where there may be none; elsewhere it is sent as typed, for the backend to refuse.
  if (blank && 'null_label' in each) return { sent: null }
  return { sent: blank || each.type === 'str' ? typed : other }
}

describe('the settings screen', () => {
  it('says what each setting is and why, and lists the features held with when each ends', async () => {
    await fc.assert(
      fc.asyncProperty(settings, features, fc.boolean(), fc.boolean(), async (drawn, owned, readable, known) => {
        const extras = known ? owned : []
        serve((call) => {
          if (call.path === '/v0/features/') return known ? json(200, owned) : json(503, {})
          return readable ? json(200, drawn, { ETag: '"v1"' }) : json(503, {})
        })
        const view = await render(<Settings />)
        const shown = readable ? drawn : []
        await waitFor(() => expect(screen.queryAllByTestId(/^setting-s\d+-row$/).length).toBe(shown.length))
        const held_ = extras.filter((each) => each.held)
        await waitFor(() => expect(Boolean(screen.queryByTestId('features-none'))).toBe(held_.length === 0))
        for (const each of shown) {
          expect(screen.getByTestId(`setting-${each.name}-label`).props.children).toBe(each.label ?? each.name)
          const forced = each.forced_reason ? `Set by staff: ${each.forced_reason}` : 'Set by staff.'
          const why = each.origin === 'forced' ? forced : WHY[each.origin]
          expect(screen.queryByTestId(`setting-${each.name}-why`)?.props.children ?? null).toBe(why)
        }
        for (const each of held_) {
          const ends = each.grants.map((grant) => grant.expires_at)
          const forGood = ends.length === 0 || ends.includes(null)
          expect(Boolean(screen.queryByTestId(`feature-${each.name}-until`))).toBe(!forGood)
        }
        await view.unmount()
      }),
      // A held feature named and unnamed, ending and for good, whatever the seed draws.
      {
        examples: [
          [
            [],
            [
              { name: 'f0', label: null, held: true, grants: [] },
              { name: 'f1', label: 'Pro', held: true, grants: [{ expires_at: '2027-01-01T00:00:00Z' }] },
            ],
            true,
            true,
          ],
        ],
      }
    )
  })

  it('sends a change only where it may be made, against the version read, and shows what came of it', async () => {
    await fc.assert(
      fc.asyncProperty(
        settings.filter((drawn) => drawn.length > 0),
        fc.nat(),
        fc.constantFrom(...ANSWERS),
        fc.boolean(),
        fc.boolean(),
        async (drawn, pick, answer, versioned, blank) => {
          const target = drawn[pick % drawn.length]
          let reads = 0
          const calls = serve((call) => {
            if (call.path === '/v0/features/') return json(200, [])
            if (call.method === 'GET') {
              reads++
              return json(200, drawn, versioned ? { ETag: `"v${reads}"` } : {})
            }
            const body = call.body as { value: unknown }
            if (answer === 'saved') return json(200, { ...target, value: body.value }, { ETag: '"v9"' })
            if (answer === 'refused value') return json(400, { value: ['Too big.'] })
            if (answer === 'refused detail') return json(403, { detail: 'Not yours.' })
            if (answer === 'changed elsewhere') return json(412, {})
            return json(503, {})
          })
          const view = await render(<Settings />)
          await waitFor(() => expect(screen.getByTestId(`setting-${target.name}-row`)).toBeTruthy())

          const done = await act(target, blank)

          const change = calls.find((call) => call.method === 'PATCH')
          if (!done || !versioned) {
            expect(change).toBeUndefined()
          } else {
            expect(change?.path).toBe(`/v0/settings/${target.name}/`)
            expect(change?.body).toEqual({ type: target.type, value: done.sent })
            expect(change?.headers.get('If-Match')).toBe('"v1"')
            const said = {
              saved: undefined,
              'refused value': 'Too big.',
              'refused detail': 'Not yours.',
              unreachable: 'That setting could not be saved.',
              'changed elsewhere': 'Someone else changed this since you opened it. Here it is now.',
            }[answer]
            await waitFor(() => expect(screen.queryByTestId('settings-error')?.props.children).toBe(said))
            if (answer === 'changed elsewhere') await waitFor(() => expect(reads).toBe(2))
          }
          await view.unmount()
        }
      ),
      // Every answer, and every way a value is set, whatever the seed draws.
      {
        examples: [
          [[{ ...plain('int_or_null', null), null_label: 'No limit' }], 0, 'refused value', true, true],
          [[plain('bool', false)], 0, 'refused detail', true, false],
          [[plain('str', 'hi')], 0, 'unreachable', true, false],
          [[plain('int', 3)], 0, 'changed elsewhere', true, false],
          [[{ ...plain('bool_or_null', null), null_label: 'Default' }], 0, 'saved', true, false],
          [
            [
              { ...plain('int_or_null', 3), null_label: 'No limit' },
              { ...plain('bool', true), name: 's1' },
            ],
            0,
            'saved',
            true,
            false,
          ],
        ],
      }
    )
  })

  it('shows nothing it hears after the screen has gone, whether the read or a change', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('read', 'change'), async (late) => {
        const answer = held<Response>()
        const one = {
          name: 'dark',
          label: null,
          description: '',
          type: 'bool',
          value: false,
          origin: 'own',
          forced_reason: '',
          may_change: true,
        }
        const calls = serve((call) => {
          if (call.path === '/v0/features/') return json(200, [])
          return late === 'read' || call.method === 'PATCH' ? answer.promise : json(200, [one], { ETag: '"v1"' })
        })
        const view = await render(<Settings />)
        if (late === 'change') {
          await waitFor(() => expect(screen.getByTestId('setting-dark')).toBeTruthy())
          // Not awaited: the change stays out until the screen has gone.
          fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
          await waitFor(() => expect(calls.some((call) => call.method === 'PATCH')).toBe(true))
        }
        await view.unmount()
        answer.release(json(412, {}))
        await settle()
        expect(calls.filter((call) => call.path === '/v0/settings/').length).toBe(1)
      })
    )
  })
})
