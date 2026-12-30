import ProfileHistory from '@/app/(authenticated)/profile/history'
import { type ActivityPart, activityDetail, activityParts, activityTitle } from '@/lib/activity'
import i18n from '@/lib/i18n'

import { held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const t = i18n.t
const PARTS = Object.keys(activityParts(t)) as ActivityPart[]
const SOMETHING = 'Something changed on your account.'

const event = fc.record({
  // `yours` stands for one a project added.
  part: fc.constantFrom(...PARTS, 'yours'),
  action: fc.constantFrom('insert', 'update', 'delete'),
  about: fc.option(fc.constantFrom('totp', 'google', 'ada@example.test', 'curl/8'), { nil: null }),
  changes: fc.option(fc.dictionary(fc.constantFrom('email', 'first_name', 'updated_at', 'nickname'), fc.constant(1)), {
    nil: null,
  }),
  support_by: fc.option(fc.constantFrom('Ada', 'Grace'), { nil: null }),
  event_created_at: fc
    .date({ min: new Date('2000-01-01'), max: new Date('2100-01-01'), noInvalidDate: true })
    .map((at) => at.toISOString()),
})

/** Opens every folded day. */
async function unfolded() {
  for (;;) {
    const [folded] = screen.queryAllByTestId(/^history-unfold-/)
    if (!folded) return
    await fireEvent.press(folded)
  }
}

describe('the activity log screen', () => {
  it('lists every page in order, a page each time older events are asked for, and asks no further', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(event, { maxLength: 3 }), { minLength: 1, maxLength: 4 }), async (pages) => {
        let id = 0
        const numbered = pages.map((events) => events.map((each) => ({ ...each, event_id: ++id })))
        // Pages are asked for one at a time, in order, so the nth history read is page n.
        let read = 0
        const calls = serve((call) =>
          call.path.endsWith('/history/')
            ? json(200, { results: numbered[read++], total_pages: pages.length })
            : json(200, { id: 'u1' })
        )
        const view = await render(<ProfileHistory />)
        for (let shown = 1; shown < pages.length; shown++) {
          await fireEvent.press(await screen.findByTestId('profile-history-more'))
        }
        await waitFor(() => expect(calls.filter((call) => call.path.endsWith('/history/')).length).toBe(pages.length))

        const all = numbered.flat()
        await waitFor(async () => {
          await unfolded()
          // A day's own are together, in the order they came in.
          const order = screen
            .queryAllByTestId(/^history-title-/)
            .map((row) => Number(row.props.testID.split('-').at(-1)))
          expect([...order].sort((a, b) => a - b)).toEqual(all.map((each) => each.event_id))
        })
        expect(screen.queryByTestId('profile-history-more')).toBeNull()
        expect(Boolean(screen.queryByTestId('profile-history-empty'))).toBe(all.length === 0)
        await view.unmount()
      })
    )
  })

  it('says what each was, and which one it was about', async () => {
    await fc.assert(
      fc.asyncProperty(event, async (each) => {
        serve((call) =>
          call.path === '/v0/users/me/'
            ? json(200, { id: 'u1' })
            : json(200, { results: [{ ...each, event_id: 1 }], total_pages: 1 })
        )
        const view = await render(<ProfileHistory />)
        const row = each as unknown as Parameters<typeof activityTitle>[0]
        const title = await screen.findByTestId(`history-title-${each.part}-1`)
        expect(title.props.children).toBe(activityTitle(row, t))
        const about = screen.queryByTestId(`history-about-${each.part}-1`)
        expect(about?.props.children ?? null).toBe(activityDetail(row, t))
        await view.unmount()
      })
    )
  })

  it('has words for each part it knows, whatever changed about it', () => {
    const flipped = fc.constantFrom([false, true], [true, false])
    const approval = fc.constantFrom(['pending', 'approved'], ['approved', 'withdrawn'], ['approved', 'disabled'])
    const changes = fc.record({ primary: flipped, verified: flipped, approval }, { requiredKeys: [] })
    const words = (part: string, changed: object | null) =>
      activityTitle({ part, action: 'update', changes: changed } as never, t)
    for (const part of PARTS) {
      expect(activityTitle({ part, action: 'insert', changes: null } as never, t)).not.toBe(SOMETHING)
      expect(words(part, null)).toBeTruthy()
    }
    for (const about of ['totp', 'google', 'curl/8', null])
      for (const part of PARTS)
        for (const action of ['insert', 'update'])
          expect(activityDetail({ part, action, about, changes: { updated_at: [1, 2] } } as never, t)).not.toBe('')
    const changed = (changes: object | null) => activityDetail({ part: 'user', action: 'update', changes } as never, t)
    expect(changed({ email: [1, 2], updated_at: [1, 2], nickname: [1, 2] })).toBe('Email, nickname')
    expect(changed(null)).toBeNull()
    fc.assert(
      fc.property(changes, (changed) => {
        let expected = 'Email address changed'
        if (changed.verified?.[1]) expected = 'Email address confirmed'
        if (changed.primary?.[1]) expected = 'Email address made primary'
        expect(words('email', changed)).toBe(expected)
      }),
      { examples: [[{ primary: [false, true] }], [{ verified: [false, true] }], [{}]] }
    )
{%- if cookiecutter.oauth_provider != "excluded" %}
    for (const [to, said] of [
      ['approved', 'Application approved'],
      ['withdrawn', 'Application withdrawn'],
      ['disabled', 'Application changed'],
    ])
      expect(words('application', { approval: ['pending', to] })).toBe(said)
{%- endif %}
  })

  it('asks for the types chosen from the first page on, and all of them once none is', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...PARTS), async (part) => {
        const calls = serve((call) =>
          call.path === '/v0/users/me/' ? json(200, { id: 'u1' }) : json(200, { results: [], total_pages: 1 })
        )
        const view = await render(<ProfileHistory />)
        await fireEvent.press(await screen.findByTestId('profile-history-filters-types'))
        const asked = () => calls.filter((call) => call.path.endsWith('/history/')).at(-1)?.search
        for (const [search, said] of [
          [`?page=1&part=${part}`, 'Nothing here.'],
          ['?page=1', 'Nothing to show yet.'],
        ]) {
          await fireEvent.press(screen.getByTestId(`profile-history-filters-${part}`))
          await waitFor(() => expect(asked()).toBe(search))
          await waitFor(() => expect(screen.getByTestId('profile-history-empty').props.children).toBe(said))
        }
        await view.unmount()
      })
    )
  })

  it('asks for the day chosen, marks those that have some, and goes back to all', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), fc.boolean(), async (known, counted) => {
        const calls = serve((call) => {
          if (call.path === '/v0/users/me/') return known ? json(200, { id: 'u1' }) : json(403, {})
          if (call.path.endsWith('/days/'))
            return json(200, { days: [`${new URLSearchParams(call.search).get('month')}`] })
          if (call.path.endsWith('/counts/')) return counted ? json(200, { counts: { email: 1 } }) : json(503, {})
          return json(200, { results: [], total_pages: 1, count: 0 })
        })
        const view = await render(<ProfileHistory />)
        await waitFor(() => expect(screen.getByTestId('profile-history-empty')).toBeTruthy())
        await fireEvent.press(screen.getByTestId('profile-history-filters-first'))
        await fireEvent.press(screen.getByTestId('profile-history-filters-calendar-previous'))
        await waitFor(() => expect(screen.queryAllByTestId(/-01-has$/)).toHaveLength(known ? 1 : 0))
        const [first] = screen.getAllByTestId(/^profile-history-filters-calendar-\d{4}-\d\d-01$/)
        const day = first.props.testID.slice(-10)
        await fireEvent.press(first)
        const asked = () => calls.filter((call) => call.path.endsWith('/history/')).at(-1)?.search
        const wanted = known ? `?page=1&happened_from=${day}&happened_until=${day}` : undefined
        await waitFor(() => expect(asked()).toBe(wanted))
        await fireEvent.press(screen.getByTestId('profile-history-filters-types'))
        await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(known && counted ? 1 : PARTS.length))
        await fireEvent.press(screen.getByTestId('profile-history-narrowed-all'))
        await waitFor(() => expect(asked()).toBe(known ? '?page=1' : undefined))
        await view.unmount()
      }),
      {
        examples: [
          [true, true],
          [true, false],
          [false, true],
        ],
      }
    )
  })

  it('shows an empty history, offering nothing older, when the account or its history cannot be read', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('account', 'history'),
        fc.constantFrom(401, 404, 503),
        async (unread, status) => {
          // Only the account itself may still be read.
          const readable = (call: { path: string }) => call.path === '/v0/users/me/' && unread !== 'account'
          serve((call) => (readable(call) ? json(200, { id: 'u1' }) : json(status, {})))
          const view = await render(<ProfileHistory />)
          await waitFor(() => expect(screen.getByTestId('profile-history-empty')).toBeTruthy())
          expect(screen.queryByTestId('profile-history-more')).toBeNull()
          await view.unmount()
        }
      )
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(event, { minLength: 1, maxLength: 3 }), async (events) => {
        const answer = held<Response>()
        serve(({ path }) => {
          if (path.endsWith('/history/')) return answer.promise
          return path.endsWith('/counts/') ? answer.promise.then(() => json(200, {})) : json(200, { id: 'u1' })
        })
        const view = await render(<ProfileHistory />)
        await view.unmount()
        answer.release(
          json(200, { results: events.map((each, at) => ({ ...each, event_id: at + 1 })), total_pages: 1 })
        )
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId(/^history-/)).toBeNull()
      })
    )
  })
})
