import ProfileConnections from '@/app/(authenticated)/profile/connections'
import { sayingYes } from '@/jest/sayingYes'
import i18n from '@/lib/i18n'

import { text } from '../../support/backend'
import { forgetNavigation, proving } from '../../support/navigation'
import {
  type Drawn,
  REFUSED,
  type Refused,
  held,
  json,
  ok,
  refusal,
  refusalDetails,
  said,
  serve,
  slug,
} from '../../support/signedIn/server'
import { GoogleSignin } from '@react-native-google-signin/google-signin'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import fc from 'fast-check'
import { Platform } from 'react-native'

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn() },
}))
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { EMAIL: 'EMAIL' },
}))

const googleSignIn = GoogleSignin.signIn as jest.Mock
const appleSignIn = AppleAuthentication.signInAsync as jest.Mock
const TOKEN = '/v0/app/auth/provider/token'

const originalOS = Platform.OS
beforeAll(() => {
  process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'google,apple'
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client'
})
afterAll(() => {
  Platform.OS = originalOS
  delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
})

const connection = fc.record({
  id: fc.integer({ min: 1, max: 99999 }),
  provider: fc.record({ id: slug, name: text }),
  uid: fc.stringMatching(/^[0-9]{4,12}$/),
  display: fc.record({ name: text }),
})
const connections = fc.uniqueArray(connection, { selector: (row) => row.id, maxLength: 4 })
type Connection = Drawn<typeof connection>

function shown(rows: Connection[]) {
  for (const row of rows) {
    expect(screen.getByTestId(`connection-label-${row.id}`).props.children).toBe(row.provider.name)
  }
  expect(screen.queryAllByTestId(/^connection-row-/)).toHaveLength(rows.length)
  expect(!!screen.queryByTestId('profile-connections-empty')).toBe(rows.length === 0)
}

beforeEach(sayingYes)

describe('the connected accounts screen', () => {
  it('lists every connected account, or says there are none', async () => {
    await fc.assert(
      fc.asyncProperty(connections, fc.boolean(), async (rows, answered) => {
        serve(() => (answered ? ok(rows) : json(401, { status: 401, meta: {} })))
        const view = await render(<ProfileConnections />)
        await waitFor(() => shown(answered ? rows : []))
        await view.unmount()
      })
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(connections, async (rows) => {
        const answer = held<Response>()
        serve(() => answer.promise)
        const view = await render(<ProfileConnections />)
        await view.unmount()
        answer.release(ok(rows))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryAllByTestId(/^connection-row-/)).toHaveLength(0)
      })
    )
  })

  it("disconnects the account pressed by its provider and uid, and shows only the server's list after", async () => {
    await fc.assert(
      fc.asyncProperty(
        connections.filter((rows) => rows.length > 0),
        fc.nat(),
        connections,
        fc.boolean(),
        async (before, index, after, accepted) => {
          const target = before[index % before.length]
          const calls = serve(({ method }) => {
            if (method === 'GET') return ok(before)
            return accepted ? ok(after) : json(400, { status: 400, errors: [] })
          })
          const view = await render(<ProfileConnections />)
          await waitFor(() => shown(before))
          await fireEvent.press(screen.getByTestId(`disconnect-${target.id}`))
          await waitFor(() => expect(calls).toHaveLength(2))
          expect(calls[1]).toMatchObject({
            method: 'DELETE',
            path: '/v0/app/account/providers',
            body: { provider: target.provider.id, account: target.uid },
          })
          await waitFor(() => shown(accepted ? after : before))
          await view.unmount()
        }
      )
    )
  })

  it('connects the account the picker gives, proving first when stale, and says why it could not', async () => {
    type Picked = 'token' | 'cancelled' | 'failed'
    type Answer = 'connected' | 'stale' | Refused
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<'google' | 'apple'>('google', 'apple'),
        fc.constantFrom<Picked>('token', 'cancelled', 'failed'),
        fc.constantFrom<Answer>('connected', 'stale', ...REFUSED),
        fc.stringMatching(/^[A-Za-z0-9._-]{8,40}$/),
        connections,
        refusalDetails,
        async (provider, picked, answer, idToken, after, details) => {
          forgetNavigation()
          googleSignIn.mockReset()
          appleSignIn.mockReset()
          Platform.OS = 'ios'
          if (provider === 'google') {
            if (picked === 'failed') googleSignIn.mockRejectedValue(new Error('no play services'))
            else
              googleSignIn.mockResolvedValue(
                picked === 'token' ? { type: 'success', data: { idToken } } : { type: 'cancelled' }
              )
          } else if (picked === 'failed') {
            appleSignIn.mockRejectedValue(new Error('no'))
          } else if (picked === 'cancelled') {
            appleSignIn.mockRejectedValue(Object.assign(new Error('cancelled'), { code: 'ERR_REQUEST_CANCELED' }))
          } else {
            appleSignIn.mockResolvedValue({ identityToken: idToken })
          }
          let connected = false
          const calls = serve(({ method, path }) => {
            if (method === 'GET') return ok(connected ? after : [])
            if (path !== TOKEN) return json(500, {})
            if (answer === 'connected') {
              connected = true
              return ok({ user: { id: 1 } }, { is_authenticated: true })
            }
            if (answer === 'stale') {
              return json(
                401,
                { status: 401, data: { flows: [{ id: 'reauthenticate' }] }, meta: { is_authenticated: true } },
                { 'X-Reauthentication-Required': '1' }
              )
            }
            return refusal(answer, details)
          })
          const view = await render(<ProfileConnections />)
          await waitFor(() => shown([]))

          await fireEvent.press(screen.getByTestId(`connect-${provider}`))
          await act(() => new Promise((settle) => setTimeout(settle, 0)))

          const posts = calls.filter(({ method }) => method === 'POST')
          const fallback = i18n.t('profileConnectionsConnectError')
          const error = () => screen.queryByTestId('profile-connections-error')?.props.children
          if (picked !== 'token') {
            expect(posts).toEqual([])
            expect(error()).toBe(picked === 'failed' ? fallback : undefined)
          } else {
            const token = provider === 'google' ? { id_token: idToken, client_id: 'web-client' } : { id_token: idToken }
            expect(posts).toEqual([
              expect.objectContaining({ path: TOKEN, body: { provider, process: 'connect', token } }),
            ])
            if (answer === 'connected') await waitFor(() => shown(after))
            else shown([])
            // Once: the screen leaves the sending to the fetch underneath.
            expect(proving.asked).toHaveBeenCalledTimes(answer === 'stale' ? 1 : 0)
            if (answer === 'connected' || answer === 'stale') expect(error()).toBeUndefined()
            else expect(error()).toBe(said(answer, details, 'profileConnectionsConnectError'))
          }
          await waitFor(() =>
            expect(screen.getByTestId(`connect-${provider}`).props.accessibilityState.disabled).toBe(false)
          )
          await view.unmount()
        }
      ),
      {
        // Every picker outcome and every answer, whatever the seed draws.
        examples: [
          ...(['google', 'apple'] as const).flatMap((provider) =>
            (['token', 'cancelled', 'failed'] as const).map((picked) => [provider, picked, 'connected'] as const)
          ),
          ...(['connected', 'stale', ...REFUSED] as const).map((answer) => ['google', 'token', answer] as const),
        ].map(
          ([provider, picked, answer]) =>
            [provider, picked, answer, 'abcdefgh', [], { message: 'No.', code: 'no', retryAfter: 5 }] as [
              'google' | 'apple',
              Picked,
              Answer,
              string,
              Connection[],
              Drawn<typeof refusalDetails>,
            ]
        ),
      }
    )
  })

  it('heeds nothing it hears of after the screen has gone, an answer or a failed picker', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('answer', 'failed picker'), async (late) => {
        forgetNavigation()
        Platform.OS = 'ios'
        const picker = held<boolean>()
        googleSignIn.mockReset().mockImplementation(async () => {
          if (!(await picker.promise)) throw new Error('no play services')
          return { type: 'success', data: { idToken: 'abcdefgh' } }
        })
        const answer = held<Response>()
        const calls = serve(({ method }) => (method === 'GET' ? ok([]) : answer.promise))
        const view = await render(<ProfileConnections />)
        await waitFor(() => shown([]))
        if (late === 'answer') picker.release(true)
        // Not awaited: fireEvent's act() would wait on what is held, and keeps waitFor from looking meanwhile.
        fireEvent.press(screen.getByTestId('connect-google'))
        const out = () =>
          late === 'answer' ? calls.some(({ method }) => method === 'POST') : googleSignIn.mock.calls.length > 0
        for (let turn = 0; turn < 50 && !out(); turn++) await new Promise((settle) => setTimeout(settle, 10))
        expect(out()).toBe(true)
        await view.unmount()
        await act(() => new Promise((settle) => setTimeout(settle, 0)))
        if (late === 'answer') answer.release(ok({ user: { id: 1 } }, { is_authenticated: true }))
        else picker.release(false)
        await act(() => new Promise((settle) => setTimeout(settle, 0)))
        // Connected, which would read the list afresh were it still there.
        expect(calls.filter(({ method }) => method === 'GET')).toHaveLength(1)
      })
    )
  })

  it('offers Apple and Google on either platform', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom<typeof Platform.OS>('ios', 'android'), async (os) => {
        Platform.OS = os
        serve(() => ok([]))
        const view = await render(<ProfileConnections />)
        expect(screen.getByTestId('connect-google')).toBeTruthy()
        expect(!!screen.queryByTestId('connect-apple')).toBe(true)
        await view.unmount()
      })
    )
  })
})
