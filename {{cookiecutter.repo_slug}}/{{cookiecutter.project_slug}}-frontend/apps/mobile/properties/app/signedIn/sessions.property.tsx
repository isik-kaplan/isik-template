import ProfileSessions from '@/app/(authenticated)/profile/sessions'
import { sayingYes } from '@/jest/sayingYes'
import { formatUserAgent } from '@/lib/formatUserAgent'

import { type Call, type Drawn, held, json, ok, serve as serveAll } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'
import fc from 'fast-check'

const session = fc.record({
  id: fc.integer({ min: 1, max: 99999 }),
  ip: fc.ipV4(),
  is_current: fc.boolean(),
  user_agent: fc.string({ maxLength: 20 }),
  created_at: fc.integer({ min: 0, max: 2_000_000_000 }),
})
const sessions = fc.uniqueArray(session, { selector: (row) => row.id, maxLength: 4 })
type Session = Drawn<typeof session>

const PATH = '/v0/app/auth/sessions'
const SUPPORT = '/v0/users/me/support-sessions/'

// Support has never signed in as them here: the support list is a property of its own below.
function serve(answer: (call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = []
  serveAll((call) => {
    if (call.path === SUPPORT) return json(200, [])
    calls.push(call)
    return answer(call)
  })
  return calls
}

function shown(rows: Session[]) {
  for (const row of rows) {
    const label = (screen.getByTestId(`session-label-${row.id}`).props.children as string[]).join('')
    const device = formatUserAgent(row.user_agent).name ?? 'Unknown device'
    expect(label).toBe(`${device}${row.is_current ? ' (this device)' : ''}`)
    expect(!!screen.queryByTestId(`revoke-session-${row.id}`)).toBe(!row.is_current)
  }
  expect(screen.queryAllByTestId(/^session-row-/)).toHaveLength(rows.length)
  expect(!!screen.queryByTestId('revoke-other-sessions')).toBe(rows.some((row) => !row.is_current))
}

beforeEach(sayingYes)

describe('the active sessions screen', () => {
  it("lists every session, offering to end each but this device's", async () => {
    await fc.assert(
      fc.asyncProperty(sessions, fc.boolean(), async (rows, answered) => {
        serve(() => (answered ? ok(rows) : json(401, { status: 401, meta: {} })))
        const view = await render(<ProfileSessions />)
        await waitFor(() => shown(answered ? rows : []))
        await view.unmount()
      })
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(sessions, async (rows) => {
        const answer = held<Response>()
        serve(() => answer.promise)
        const view = await render(<ProfileSessions />)
        await view.unmount()
        answer.release(ok(rows))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryAllByTestId(/^session-row-/)).toHaveLength(0)
      })
    )
  })

  it("ends exactly the sessions asked for, holds the buttons meanwhile, and shows only the server's list after", async () => {
    await fc.assert(
      fc.asyncProperty(
        sessions,
        session,
        fc.constantFrom('one', 'all others'),
        sessions,
        fc.boolean(),
        async (rest, picked, which, after, accepted) => {
          const target = { ...picked, is_current: false }
          const before = [target, ...rest.filter((row) => row.id !== target.id)]
          const others = before.filter((row) => !row.is_current).map((row) => row.id)
          const answer = held<Response>()
          const calls = serve(({ method }) => (method === 'GET' ? ok(before) : answer.promise))
          const view = await render(<ProfileSessions />)
          await waitFor(() => shown(before))
          const button = which === 'one' ? `revoke-session-${target.id}` : 'revoke-other-sessions'
          // Not awaited: its act() would wait on the answer still held back.
          const pressing = fireEvent.press(screen.getByTestId(button))
          await waitFor(() => expect(calls).toHaveLength(2))
          const ending = which === 'one' ? [target.id] : others
          expect(calls[1]).toMatchObject({ method: 'DELETE', path: PATH, body: { sessions: ending } })
          await waitFor(() => expect(screen.getAllByText('Revoking…')).toHaveLength(ending.length))
          for (const id of others) {
            const label = ending.includes(id) ? 'Revoking…' : 'Revoke'
            expect(screen.getByTestId(`revoke-session-${id}`).props.accessibilityState.disabled).toBe(
              ending.includes(id)
            )
            expect(within(screen.getByTestId(`revoke-session-${id}`)).getByText(label)).toBeTruthy()
          }
          expect(screen.getByTestId('revoke-other-sessions').props.accessibilityState.disabled).toBe(true)
          answer.release(accepted ? ok(after) : json(400, { status: 400, errors: [] }))
          await pressing
          await waitFor(() => expect(screen.queryByText('Revoking…')).toBeNull())
          shown(accepted ? after : before)
          await view.unmount()
        }
      )
    )
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('marks each session support is in with who, and lists every time support signed in, whatever answers', async () => {
    await fc.assert(
      fc.asyncProperty(
        sessions,
        fc.array(
          fc.record({
            impersonator_label: fc.constantFrom('Ada', 'Grace'),
            ended: fc.boolean(),
            in: fc.nat(),
          }),
          { maxLength: 3 }
        ),
        fc.boolean(),
        async (rows, drawn, readable) => {
          const support = drawn.map((each, at) => ({
            id: `s${at}`,
            impersonator_label: each.impersonator_label,
            // Some in a session listed, some in one long gone.
            session: rows.length && each.in % 2 ? rows[each.in % rows.length].id : null,
            created_at: '2027-01-02T10:00:00Z',
            ended_at: each.ended ? '2027-01-02T11:00:00Z' : null,
          }))
          serveAll((call) => (call.path !== SUPPORT ? ok(rows) : json(readable ? 200 : 503, readable ? support : {})))
          const view = await render(<ProfileSessions />)
          await waitFor(() => expect(screen.queryAllByTestId(/^session-row-/)).toHaveLength(rows.length))
          const listed = readable ? support : []
          await waitFor(() => expect(screen.queryAllByTestId(/^support-session-s\d+$/)).toHaveLength(listed.length))
          for (const row of rows) {
            // The last support session named for it wins, as a Map built in order keeps.
            const by = [...listed].reverse().find((each) => each.session === row.id)?.impersonator_label
            expect(screen.queryByTestId(`session-support-${row.id}`)?.props.children).toBe(
              by && `Support session by ${by}`
            )
          }
          for (const each of listed) {
            expect(screen.getByTestId(`support-session-${each.id}-when`).props.children).toMatch(
              each.ended_at ? / to / : /going on now$/
            )
          }
          await view.unmount()
        }
      )
    )
  })

  it('shows no support sessions it hears of after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('Ada', 'Grace'), async (name) => {
        const answer = held<Response>()
        serveAll((call) => (call.path === SUPPORT ? answer.promise : ok([])))
        const view = await render(<ProfileSessions />)
        await view.unmount()
        answer.release(
          json(200, [
            { id: 's0', impersonator_label: name, session: null, created_at: '2027-01-02T10:00:00Z', ended_at: null },
          ])
        )
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('support-session-s0')).toBeNull()
      })
    )
  })
{%- endif %}
})
