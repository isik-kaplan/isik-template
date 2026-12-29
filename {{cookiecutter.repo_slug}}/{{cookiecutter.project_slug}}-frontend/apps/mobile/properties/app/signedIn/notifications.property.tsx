import Notifications from '@/app/(authenticated)/notifications'

import { text } from '../../support/backend'
import { type Drawn, held, json, serve as serveAll, slug } from '../../support/signedIn/server'
import { kept } from '../../support/store'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const when = fc
  .date({ min: new Date('2020-01-01T00:00:00Z'), max: new Date('2030-01-01T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString())

const item = fc.record({
  id: fc.uuid(),
  kind: slug,
  variant: fc.constant(null),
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
/** `serveAll` for the inbox alone: the types there are to choose are read beside it. */
function serve(answer: Parameters<typeof serveAll>[0], kinds: object[] = []) {
  const asked: ReturnType<typeof serveAll> = []
  serveAll((call) => {
    if (call.path === '/v0/notifications/kinds/') return json(200, kinds)
    asked.push(call)
    return answer(call)
  })
  return asked
}

function shown(rows: Item[]) {
  for (const row of rows) {
    expect(screen.queryByTestId(`notification-title-${row.id}`)?.props.children ?? null).toBe(row.title)
    expect(screen.getByTestId(`notification-message-${row.id}`).props.children).toBe(row.message ?? row.kind)
    expect(!!screen.queryByTestId(`notification-unread-${row.id}`)).toBe(!row.read_at)
    expect(screen.getByTestId(`notification-read-${row.id}`).props.accessibilityState.disabled).toBe(!!row.read_at)
  }
  expect(screen.queryAllByTestId(/^notification-message-/)).toHaveLength(rows.length)
  expect(!!screen.queryByTestId('notifications-read-all')).toBe(rows.some((row) => !row.read_at))
}

describe('the notifications screen', () => {
  it('lists every notification by its message or else its kind, and says so once there are none', async () => {
    await fc.assert(
      fc.asyncProperty(items, fc.boolean(), fc.boolean(), async (rows, answered, signedIn) => {
        kept.clear()
        if (signedIn) kept.set('session_token', 'a-token')
        const calls = serve(() => (answered ? page(rows) : failed()))
        const view = await render(<Notifications />)
        const listed = answered ? rows : []
        await waitFor(() => expect(!!screen.queryByTestId('notifications-empty')).toBe(listed.length === 0))
        shown(listed)
        expect(calls[0].headers.get('X-Session-Token')).toBe(signedIn ? 'a-token' : null)
        await view.unmount()
      })
    )
  })

  it('asks for the types chosen, of those that reach an inbox, and all of them once none is', async () => {
    const kind = fc.record({
      kind: slug,
      label: fc.option(text, { nil: null }),
      channels: fc.constantFrom({ inbox: { policy: 'mandatory' } }, { inbox: { policy: 'never' } }, {}),
    })
    const kinds = fc.uniqueArray(kind, { selector: (each) => each.kind, maxLength: 3 })
    await fc.assert(
      fc.asyncProperty(kinds, slug, items, async (others, first, rows) => {
        const chosen = { kind: first, label: null, channels: { inbox: { policy: 'default_on' } } }
        const all = [chosen, ...others.filter((each) => each.kind !== first)]
        const calls = serve(({ search }) => page(search.includes('kind') ? [] : rows), all)
        const view = await render(<Notifications />)
        await fireEvent.press(await screen.findByTestId('notifications-types-open'))
        expect(screen.getAllByTestId(/^notifications-types-(?!open)/)).toHaveLength(
          all.filter(({ channels }) => 'inbox' in channels && channels.inbox?.policy !== 'never').length
        )
        for (const search of [`?page=1&kind=${first}`, '?page=1']) {
          await fireEvent.press(screen.getByTestId(`notifications-types-${first}`))
          await waitFor(() => expect(calls.at(-1)?.search).toBe(search))
        }
        await waitFor(() => shown(rows))
        await view.unmount()
      })
    )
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
        serve(() => answer.promise)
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
        await fireEvent.press(screen.getByTestId(`notification-read-${target.id}`))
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
