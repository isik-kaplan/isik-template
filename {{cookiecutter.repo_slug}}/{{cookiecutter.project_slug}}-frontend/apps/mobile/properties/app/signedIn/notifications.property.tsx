import Notifications from '@/app/(authenticated)/notifications'
import i18n from '@/lib/i18n'
import { type Topic, inboxTopics } from '@/lib/inboxTopics'

import { text } from '../../support/backend'
import { type Drawn, held, json, serve as serveAll, slug } from '../../support/signedIn/server'
import { kept } from '../../support/store'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const TOPICS = Object.keys(inboxTopics(i18n.t)) as Topic[]

const when = fc
  .date({ min: new Date('2020-01-01T00:00:00Z'), max: new Date('2030-01-01T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString())

const item = fc.record({
  id: fc.uuid(),
  kind: fc.oneof(slug, fc.constantFrom('second_factor_reset', 'account_changed')),
  variant: fc.constantFrom(null, 'password_changed'),
  topic: fc.constantFrom(...TOPICS),
  title: fc.option(text, { nil: null }),
  message: fc.option(text, { nil: null }),
  subject_label: fc.constant(null),
  subject_id: fc.constant(null),
  payload: fc.constant({}),
  read_at: fc.option(when, { nil: null }),
  created_at: when,
})
const items = fc.uniqueArray(item, { selector: (row) => row.id, maxLength: 4 })
type Item = Drawn<typeof item>

const INBOX = '/v0/notifications/inbox/'
const page = (results: Item[], total_pages = 1) => json(200, { count: results.length, total_pages, results })
const failed = () => json(503, {})
/** `serveAll` for the inbox alone: how many there are of each topic is read beside it. */
function serve(answer: Parameters<typeof serveAll>[0], counts?: Record<string, number>) {
  const asked: ReturnType<typeof serveAll> = []
  serveAll((call) => {
    if (call.path === `${INBOX}counts/`) return counts ? json(200, { counts }) : failed()
    if (call.path === `${INBOX}days/`) return failed()
    asked.push(call)
    return answer(call)
  })
  return asked
}

const has = (testID: string) => screen.queryByTestId(testID) !== null
const isUnread = (id: string) => screen.getByTestId(`notification-title-${id}`).props.style.fontWeight === '600'

/** Every row can be brought up: those of a folded day once it is opened. */
async function shown(rows: Item[]) {
  for (;;) {
    const [folded] = screen.queryAllByTestId(/^notification-unfold-/)
    if (!folded) break
    await fireEvent.press(folded)
  }
  expect(screen.queryAllByTestId(/^notification-title-/)).toHaveLength(rows.length)
  for (const row of rows) {
    expect(screen.getByTestId(`notification-title-${row.id}`).props.children).toBe(row.title ?? row.message ?? row.kind)
    expect(isUnread(row.id)).toBe(!row.read_at)
  }
  expect(has('notifications-read-all')).toBe(rows.some((row) => !row.read_at))
}

describe('the notifications screen', () => {
  it('lists every notification by its title, its message or else its kind, and says so once there are none', async () => {
    await fc.assert(
      fc.asyncProperty(items, fc.boolean(), fc.boolean(), async (rows, answered, signedIn) => {
        kept.clear()
        if (signedIn) kept.set('session_token', 'a-token')
        const calls = serve(() => (answered ? page(rows) : failed()))
        const view = await render(<Notifications />)
        const listed = answered ? rows : []
        await waitFor(() => expect(!!screen.queryByTestId('notifications-empty')).toBe(listed.length === 0))
        await shown(listed)
        expect(calls[0].headers.get('X-Session-Token')).toBe(signedIn ? 'a-token' : null)
        await view.unmount()
      })
    )
  })

  it('says all of one in full, with where to go on from it', async () => {
    await fc.assert(
      fc.asyncProperty(item, async (row) => {
        serve(() => page([row]))
        const view = await render(<Notifications />)
        await screen.findByTestId(`notification-title-${row.id}`)
        expect(screen.queryByTestId(`notification-message-${row.id}`)?.props.children).toBe(
          row.title ? (row.message ?? row.kind) : undefined
        )
        const step = { second_factor_reset: '/profile/two-factor', account_changed: row.variant && '/profile/password' }
        expect(screen.queryByTestId(`notification-step-${row.id}`)?.props.accessibilityHint ?? null).toBe(
          step[row.kind as keyof typeof step] ?? null
        )
        await view.unmount()
      })
    )
  })

  it('offers the topics there are any of, asks for the one chosen, and goes back to all', async () => {
    await fc.assert(
      fc.asyncProperty(fc.subarray(TOPICS, { minLength: 1 }), items, async (some, rows) => {
        const calls = serve(
          ({ search }) => page(search.includes('topic') ? [] : rows),
          Object.fromEntries(some.map((topic) => [topic, 1]))
        )
        const view = await render(<Notifications />)
        await fireEvent.press(screen.getByTestId('notifications-filters-types'))
        await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(some.length))
        await fireEvent.press(screen.getByTestId(`notifications-filters-${some[0]}`))
        await waitFor(() => expect(calls.at(-1)?.search).toBe(`?page=1&topic=${some[0]}`))
        await waitFor(() => expect(screen.getByTestId('notifications-narrowed-found').props.children).toBe('0 found'))
        await fireEvent.press(screen.getByTestId('notifications-narrowed-all'))
        await waitFor(() => expect(calls.at(-1)?.search).toBe('?page=1'))
        await waitFor(() => shown(rows))
        await view.unmount()
      })
    )
  })

  it('asks for the day chosen, and marks none where the days cannot be read', async () => {
    const calls = serve(() => page([]))
    await render(<Notifications />)
    await fireEvent.press(screen.getByTestId('notifications-filters-first'))
    await fireEvent.press(screen.getByTestId('notifications-filters-calendar-previous'))
    const [first] = screen.getAllByTestId(/^notifications-filters-calendar-\d{4}-\d\d-01$/)
    const day = first.props.testID.slice(-10)
    await fireEvent.press(first)
    await waitFor(() => expect(calls.at(-1)?.search).toBe(`?page=1&happened_from=${day}&happened_until=${day}`))
    expect(screen.queryAllByTestId(/-has$/)).toEqual([])
  })

  it('shows every page once older ones are asked for, however they overlap', async () => {
    const pages = fc.array(items, { minLength: 1, maxLength: 4 })
    await fc.assert(
      fc.asyncProperty(pages, async (all) => {
        const calls = serve(({ search }) => page(all[Number(new URLSearchParams(search).get('page')) - 1], all.length))
        const view = await render(<Notifications />)
        for (let asked = 1; asked < all.length; asked++) {
          await fireEvent.press(await screen.findByTestId('notifications-older'))
          await waitFor(() => expect(calls).toHaveLength(asked + 1))
        }
        const once = new Map<string, Item>()
        for (const row of all.flat()) if (!once.has(row.id)) once.set(row.id, row)
        await waitFor(() => shown([...once.values()]))
        await waitFor(() => expect(screen.queryByTestId('notifications-older')).toBeNull())
        await view.unmount()
      })
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(items, async (rows) => {
        const answer = held<Response>()
        serveAll(({ path }) => answer.promise.then((listed) => (path === INBOX ? listed : json(200, { counts: {} }))))
        const view = await render(<Notifications />)
        await view.unmount()
        answer.release(page(rows))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('notifications-empty')).toBeNull()
      })
    )
  })

  it('marks the one pressed as the server answers it, leaving the rest and keeping it on a failure', async () => {
    await fc.assert(
      fc.asyncProperty(items, item, when, fc.boolean(), async (rest, picked, readAt, accepted) => {
        const target = { ...picked, read_at: null }
        const before = [target, ...rest.filter((row) => row.id !== target.id)]
        const answered = { ...target, read_at: readAt }
        const calls = serve(({ method }) => {
          if (method === 'GET') return page(before)
          return accepted ? json(200, answered) : failed()
        })
        const view = await render(<Notifications />)
        await waitFor(() => shown(before))
        await fireEvent.press(screen.getByTestId(`notification-press-${target.id}`))
        await waitFor(() => expect(calls).toHaveLength(2))
        expect(calls[1]).toMatchObject({ method: 'POST', path: `${INBOX}${target.id}/read/` })
        await waitFor(() => shown(accepted ? [answered, ...before.slice(1)] : before))
        await view.unmount()
      })
    )
  })

  it('marks all read, then shows the inbox as the server lists it after, or keeps what it had', async () => {
    await fc.assert(
      fc.asyncProperty(items, item, items, fc.boolean(), async (rest, picked, after, relisted) => {
        const before = [{ ...picked, read_at: null }, ...rest.filter((row) => row.id !== picked.id)]
        const calls = serve(({ method }) => {
          if (method === 'POST') return new Response(null, { status: 204 })
          return calls.length === 1 || relisted ? page(calls.length === 1 ? before : after) : failed()
        })
        const view = await render(<Notifications />)
        await waitFor(() => shown(before))
        await fireEvent.press(screen.getByTestId('notifications-read-all'))
        await waitFor(() => expect(calls).toHaveLength(3))
        expect(calls.slice(1).map((call) => `${call.method} ${call.path}`)).toEqual([
          `POST ${INBOX}read-all/`,
          `GET ${INBOX}`,
        ])
        await waitFor(() => shown(relisted ? after : before))
        await view.unmount()
      })
    )
  })
})
