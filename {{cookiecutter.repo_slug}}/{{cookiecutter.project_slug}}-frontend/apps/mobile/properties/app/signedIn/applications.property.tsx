import AuthorizedApplications from '@/app/(authenticated)/profile/applications'
import { sayingYes } from '@/jest/sayingYes'

import { held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const DESCRIBED = [{ name: 'users:read', label: 'Read people' }]
const LABELS: Record<string, string> = {
  openid: 'Know who you are',
  profile: 'See your name and username',
  email: 'See your email address',
  'users:read': 'Read people',
}

const applications = fc
  .array(
    fc.record({
      name: fc.stringMatching(/^[A-Z][a-z]{1,8}$/),
      scopes: fc.subarray(['openid', 'profile', 'email', 'users:read', 'other']),
      granted_at: fc.constant('2027-01-02T12:00:00Z'),
    }),
    { maxLength: 3 }
  )
  .map((drawn) => drawn.map((each, at) => ({ ...each, id: at + 1 })))

beforeEach(sayingYes)

describe('the connected apps screen', () => {
  it("lists every app let in with what it may do, and takes exactly the chosen one's access away", async () => {
    await fc.assert(
      fc.asyncProperty(
        applications,
        fc.boolean(),
        fc.nat(),
        fc.constantFrom(204, 403, 503),
        async (listed, described, pick, status) => {
          const calls = serve((call) => {
            if (call.path.endsWith('/delegatable-scopes/')) return described ? json(200, DESCRIBED) : json(503, {})
            if (call.method === 'GET') return json(200, listed)
            return status === 204
              ? new Response(null, { status })
              : json(status, status === 403 ? { detail: 'Not yours.' } : {})
          })
          const view = await render(<AuthorizedApplications />)
          await waitFor(() =>
            expect(Boolean(screen.queryByTestId('authorized-applications-empty'))).toBe(listed.length === 0)
          )
          await waitFor(() => expect(screen.queryAllByTestId(/^application-\d+$/).length).toBe(listed.length))
          for (const each of listed) {
            const words = each.scopes.map((scope) =>
              scope === 'users:read' && !described ? scope : (LABELS[scope] ?? scope)
            )
            expect(screen.getByTestId(`application-${each.id}-scopes`).props.children).toBe(words.join(' · '))
          }
          if (listed.length) {
            const target = listed[pick % listed.length]
            await fireEvent.press(screen.getByTestId(`application-${target.id}-revoke`))
            expect(calls.find((call) => call.method === 'DELETE')?.path).toBe(
              `/v0/authorized-applications/${target.id}/`
            )
            await waitFor(() => expect(Boolean(screen.queryByTestId(`application-${target.id}`))).toBe(status !== 204))
            expect(screen.queryByTestId('authorized-applications-error')?.props.children).toBe(
              { 204: undefined, 403: 'Not yours.', 503: 'Could not remove its access.' }[status]
            )
          }
          await view.unmount()
        }
      ),
      // Every answer to a revoke, whatever the seed draws.
      {
        examples: [204, 403, 503].map((status) => [
          [
            {
              name: 'App',
              scopes: ['openid', 'profile', 'email', 'users:read', 'other'],
              granted_at: '2027-01-02T12:00:00Z',
              id: 1,
            },
          ],
          true,
          0,
          status as 204 | 403 | 503,
        ]),
      }
    )
  })

  it('shows nothing when the list cannot be read, and nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('unread', 'list', 'revoke'), async (when) => {
        const answer = held<Response>()
        const one = { id: 1, name: 'App', scopes: [], granted_at: '2027-01-02T12:00:00Z' }
        const calls = serve((call) => {
          if (call.path.endsWith('/delegatable-scopes/')) return json(200, [])
          if (when === 'unread') return json(503, {})
          if (call.method === 'GET') return when === 'list' ? answer.promise : json(200, [one])
          return answer.promise
        })
        const view = await render(<AuthorizedApplications />)
        if (when === 'unread')
          await waitFor(() => expect(screen.getByTestId('authorized-applications-empty')).toBeTruthy())
        if (when === 'revoke') {
          await waitFor(() => expect(screen.getByTestId('application-1')).toBeTruthy())
          // Not awaited: the answer stays out until the screen has gone.
          fireEvent.press(screen.getByTestId('application-1-revoke'))
          await waitFor(() => expect(calls.some((call) => call.method === 'DELETE')).toBe(true))
        }
        await view.unmount()
        answer.release(json(503, {}))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('authorized-applications-error')).toBeNull()
      })
    )
  })
})
