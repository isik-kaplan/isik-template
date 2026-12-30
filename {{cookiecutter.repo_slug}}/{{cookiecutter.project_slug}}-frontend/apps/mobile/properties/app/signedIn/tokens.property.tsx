import Tokens from '@/app/(authenticated)/profile/tokens'

import { held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Alert } from 'react-native'

const SCOPES = [
  { name: 'users:read', label: 'Read people' },
  { name: 'users:write', label: 'Change people' },
]
const NOW = Date.parse('2027-01-10T00:00:00Z')
const DAY = 24 * 60 * 60 * 1000

const token = fc.record({
  name: fc.stringMatching(/^[A-Z][a-z]{1,8}$/),
  scopes: fc.option(fc.subarray(['users:read', 'users:write', 'other']), { nil: null }),
  expires_at: fc.option(fc.constantFrom('2027-01-01T00:00:00Z', '2027-02-01T00:00:00Z'), { nil: null }),
  last_used_at: fc.option(fc.constant('2027-01-05T00:00:00Z'), { nil: null }),
})
const tokens = fc
  .array(token, { maxLength: 3 })
  .map((drawn) => drawn.map((each, at) => ({ ...each, id: `t${at}`, token: null })))

const EXPIRIES = ['7', '30', '90', '365', 'days', 'longest'] as const

describe('the tokens screen', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW)
    // Whoever is asked says yes, after the way out that says nothing.
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _hint, buttons) => {
      for (const { onPress } of buttons!) onPress?.()
    })
  })
  afterEach(() => jest.restoreAllMocks())

  it('lists every token read, says what each may do, and makes one with what was chosen, shown once on top', async () => {
    await fc.assert(
      fc.asyncProperty(
        tokens,
        fc.stringMatching(/^ ?[A-Za-z]{0,6} ?$/),
        fc.subarray(SCOPES.map((scope) => scope.name)),
        fc.constantFrom(...EXPIRIES),
        fc.constantFrom('made', 'refused', 'unreachable'),
        fc.constantFrom(null, 1, 45, 400, undefined),
        fc.constantFrom('', '0', ' 12 ', '45', '46'),
        async (listed, name, chosen, asked, answer, limit, typed) => {
          // One the limit leaves out isn't offered.
          const expiry = Number(asked) >= (limit ?? Infinity) ? 'longest' : asked
          const calls = serve((call) => {
            if (call.path.endsWith('/scopes/')) return json(200, SCOPES)
            if (call.path.endsWith('/settings/'))
              return limit === undefined ? json(503, {}) : json(200, [{ name: 'token_lifetime_days', value: limit }])
            if (call.method === 'GET') return json(200, { results: listed, count: listed.length })
            if (answer === 'refused') return json(400, { detail: 'Too many tokens.' })
            if (answer === 'unreachable') return json(503, {})
            return json(201, { ...(call.body as object), id: 'new', last_used_at: null, token: 'pat_secret' })
          })
          const view = await render(<Tokens />)
          await waitFor(() =>
            expect(
              screen.queryAllByTestId(/^token-t\d+$/).length + Number(Boolean(screen.queryByTestId('tokens-empty')))
            ).toBe(Math.max(listed.length, 1))
          )
          for (const each of listed) {
            const scopes = each.scopes?.length
              ? each.scopes.map((scope) => SCOPES.find((known) => known.name === scope)?.label ?? scope).join(' · ')
              : 'Only what needs no permission'
            expect(screen.getByTestId(`token-${each.id}-scopes`).props.children).toBe(scopes)
          }

          // Opened, put away and opened again: what was typed the first time goes with it.
          await fireEvent.press(screen.getByTestId('token-new'))
          await fireEvent.press(screen.getByTestId('token-cancel'))
          await fireEvent.press(screen.getByTestId('token-new'))
          await fireEvent.changeText(screen.getByTestId('token-name'), name)
          // Each scope offered ticked and unticked, then the chosen ticked.
          for (const scope of SCOPES) {
            await fireEvent.press(screen.getByTestId(`token-scope-${scope.name}`))
            await fireEvent.press(screen.getByTestId(`token-scope-${scope.name}`))
          }
          for (const scope of chosen) await fireEvent.press(screen.getByTestId(`token-scope-${scope}`))
          await fireEvent.press(screen.getByTestId(`token-expiry-${expiry}`))
          if (expiry === 'days') await fireEvent.changeText(screen.getByTestId('token-days'), typed)
          const days = Number(expiry === 'days' ? typed : expiry)
          const refusedDays = expiry === 'days' && (days < 1 || days > (limit ?? Infinity))
          await fireEvent.press(screen.getByTestId('token-submit'))

          const made = calls.find((call) => call.method === 'POST')
          if (!name.trim()) {
            expect(made).toBeUndefined()
            expect(screen.getByTestId('tokens-error').props.children).toBe('Give the token a name.')
          } else if (refusedDays) {
            expect(made).toBeUndefined()
            expect(screen.getByTestId('tokens-error').props.children).toMatch(/^Give a number of days/)
          } else {
            const expires = expiry === 'longest' ? undefined : new Date(NOW + days * DAY).toISOString()
            expect(made?.body).toEqual({
              name: name.trim(),
              scopes: chosen,
              ...(expires ? { expires_at: expires } : {}),
            })
            expect(made?.headers.get('Idempotency-Key')).toBeTruthy()
            if (answer === 'made') {
              await waitFor(() => expect(screen.getByTestId('token-issued-value')).toBeTruthy())
              await fireEvent.press(screen.getByTestId('token-issued-value-show'))
              expect(screen.getByTestId('token-issued-value').props.children).toBe('pat_secret')
              expect(screen.queryAllByTestId(/^token-(t\d+|new)$/)[0].props.testID).toBe('token-new')
              await fireEvent.press(screen.getByTestId('token-issued-done'))
              expect(screen.queryByTestId('token-issued')).toBeNull()
            } else {
              await waitFor(() =>
                expect(screen.getByTestId('tokens-error').props.children).toBe(
                  answer === 'refused' ? 'Too many tokens.' : 'Could not make the token.'
                )
              )
              expect(screen.getByTestId('token-form')).toBeTruthy()
            }
          }
          await view.unmount()
        }
      ),
      // A token made and refused, by name and blank, whatever the seed draws.
      {
        examples: [
          [[], 'CI', ['users:read'], '7', 'made', null, ''],
          [[], 'CI', [], 'days', 'made', 45, ' 12 '],
          [[], 'CI', [], 'days', 'made', 45, '46'],
          [[], 'CI', [], 'days', 'made', null, ''],
          [[], 'CI', [], '30', 'made', 1, ''],
          [
            [{ name: 'Old', scopes: null, expires_at: null, last_used_at: null, id: 't0', token: null }],
            ' ',
            [],
            'longest',
            'made',
            undefined,
            '',
          ],
          [[], 'CI', [], 'longest', 'refused', null, ''],
          [[], 'CI', [], '30', 'unreachable', null, ''],
        ],
      }
    )
  })

  it('deletes exactly the token chosen, keeping it and saying why when it cannot', async () => {
    await fc.assert(
      fc.asyncProperty(
        tokens.filter((drawn) => drawn.length > 0),
        fc.nat(),
        fc.constantFrom(204, 403, 503),
        async (listed, pick, status) => {
          const target = listed[pick % listed.length]
          const calls = serve((call) => {
            if (call.path.endsWith('/scopes/') || call.path.endsWith('/settings/')) return json(200, [])
            if (call.method === 'GET') return json(200, { results: listed, count: listed.length })
            return status === 204
              ? new Response(null, { status })
              : json(status, status === 403 ? { detail: 'Not yours.' } : {})
          })
          const view = await render(<Tokens />)
          await waitFor(() => expect(screen.getByTestId(`token-${target.id}`)).toBeTruthy())

          await fireEvent.press(screen.getByTestId(`token-${target.id}-delete`))

          expect(calls.find((call) => call.method === 'DELETE')?.path).toBe(`/v0/personal-access-tokens/${target.id}/`)
          await waitFor(() => expect(Boolean(screen.queryByTestId(`token-${target.id}`))).toBe(status !== 204))
          expect(screen.queryAllByTestId(/^token-t\d+$/).length).toBe(listed.length - Number(status === 204))
          expect(screen.queryByTestId('tokens-error')?.props.children).toBe(
            { 204: undefined, 403: 'Not yours.', 503: 'Could not delete the token.' }[status]
          )
          await view.unmount()
        }
      )
    )
  })

  it('shows no tokens when they cannot be read, and nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('unread', 'list', 'make', 'delete'), async (late) => {
        const answer = held<Response>()
        const one = { id: 't0', name: 'Old', scopes: [], expires_at: null, last_used_at: null, token: null }
        const calls = serve((call) => {
          if (late === 'unread') return json(503, {})
          if (call.path.endsWith('/scopes/') || call.path.endsWith('/settings/')) return json(200, [])
          if (call.method === 'GET') return late === 'list' ? answer.promise : json(200, { results: [one], count: 1 })
          return answer.promise
        })
        const view = await render(<Tokens />)
        if (late === 'unread') await waitFor(() => expect(screen.getByTestId('tokens-empty')).toBeTruthy())
        if (late === 'make' || late === 'delete') {
          await waitFor(() => expect(screen.getByTestId('token-t0')).toBeTruthy())
          if (late === 'make') {
            await fireEvent.press(screen.getByTestId('token-new'))
            await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
          }
          // Not awaited: the answer stays out until the screen has gone.
          fireEvent.press(screen.getByTestId(late === 'make' ? 'token-submit' : 'token-t0-delete'))
          await waitFor(() => expect(calls.length).toBe(4))
        }
        await view.unmount()
        answer.release(json(503, {}))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('tokens-error')).toBeNull()
      }),
      // Each of them, whatever the seed draws.
      { examples: [['unread'], ['list'], ['make'], ['delete']] }
    )
  })
})
