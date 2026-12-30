import { ProveWithApple } from '@/components/ProveWithApple'

import i18n from '@/lib/i18n'

import { forgetNavigation, proving } from '../../support/navigation'
import {
  REFUSED,
  type Refused,
  held,
  json,
  ok,
  refusal,
  refusalDetails,
  said,
  serve,
} from '../../support/signedIn/server'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import fc from 'fast-check'

jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: jest.fn(),
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { EMAIL: 'EMAIL' },
}))
const available = AppleAuthentication.isAvailableAsync as jest.Mock
const sheet = AppleAuthentication.signInAsync as jest.Mock

const FLOWS = '/v0/users/me/reauthentication/'
const NONCE = '/v0/app/auth/provider/reauthenticate/nonce'
const TOKEN = '/v0/app/auth/provider/reauthenticate/token'
const FLOW = 'provider_token_reauthenticate'
// What the server says of the ways to prove it: Apple among them, another provider, a flow naming none, or nothing.
const ANSWERS = {
  linked: [{ id: 'reauthenticate' }, { id: FLOW, providers: [{ id: 'apple', name: 'Apple' }] }],
  'another provider': [{ id: FLOW, providers: [{ id: 'google', name: 'Google' }] }],
  'no providers named': [{ id: FLOW }],
  unreachable: null,
}
type Answer = keyof typeof ANSWERS
type Phone = 'has Apple' | 'lacks Apple' | 'cannot say'
type Outcome = 'proved' | 'closed the sheet' | 'sheet failed' | 'no nonce' | Refused

afterAll(() => {
  delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED
  delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS
})

describe('proving it is them with Apple', () => {
  it('is offered only where Apple is set up, linked and on the phone, and says nothing to a screen already gone', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.boolean(),
        fc.constantFrom<Phone>('has Apple', 'lacks Apple', 'cannot say'),
        fc.constantFrom<Answer>('linked', 'another provider', 'no providers named', 'unreachable'),
        fc.boolean(),
        async (setUp, phone, answer, leaves) => {
          process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
          process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = setUp ? 'google,apple' : 'google'
          available.mockReset()
          if (phone === 'cannot say') available.mockRejectedValue(new Error('no'))
          else available.mockResolvedValue(phone === 'has Apple')
          const flows = held<Response>()
          const calls = serve(() => flows.promise)
          const view = await render(<ProveWithApple />)
          if (leaves) await view.unmount()
          const answered = ANSWERS[answer]
          await act(async () => flows.release(answered ? json(200, answered) : json(503, {})))
          if (!setUp) expect(calls).toHaveLength(0)
          if (leaves) return
          const offered = setUp && phone === 'has Apple' && answer === 'linked'
          await waitFor(() => expect(Boolean(screen.queryByTestId('prove-with-apple'))).toBe(offered))
          await view.unmount()
        }
      ),
      {
        examples: [
          [true, 'has Apple', 'linked', false],
          [true, 'has Apple', 'linked', true],
          [false, 'has Apple', 'linked', false],
          [true, 'cannot say', 'linked', false],
          [true, 'has Apple', 'no providers named', false],
          [true, 'has Apple', 'unreachable', false],
        ],
      }
    )
  })

  it("signs the server's nonce in with Apple, and goes back only once that proves it, else says why", async () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'apple'
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9_-]{8,43}$/),
        fc.constantFrom<Outcome>('proved', 'closed the sheet', 'sheet failed', 'no nonce', ...REFUSED),
        refusalDetails,
        async (nonce, outcome, details) => {
          forgetNavigation()
          available.mockReset()
          available.mockResolvedValue(true)
          sheet.mockReset()
          if (outcome === 'closed the sheet') sheet.mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' })
          else if (outcome === 'sheet failed') sheet.mockRejectedValue(new Error('no'))
          else sheet.mockResolvedValue({ identityToken: 'the-token' })
          const calls = serve(({ path }) => {
            if (path === FLOWS) return json(200, ANSWERS.linked)
            if (path === NONCE) return outcome === 'no nonce' ? json(500, {}) : ok({ nonce })
            return outcome === 'proved' ? ok({}) : refusal(outcome as Refused, details)
          })
          const view = await render(<ProveWithApple />)
          await waitFor(() => expect(screen.getByTestId('prove-with-apple')).toBeTruthy())
          await fireEvent.press(screen.getByTestId('prove-with-apple'))
          const signed = !['closed the sheet', 'sheet failed', 'no nonce'].includes(outcome)
          // Settled: gone back, a reason shown, or the sheet closed with nothing more asked.
          await waitFor(() =>
            expect(
              proving.settled.mock.calls.length > 0 ||
                Boolean(screen.queryByTestId('prove-with-apple-error')) ||
                (outcome === 'closed the sheet' && sheet.mock.calls.length > 0)
            ).toBe(true)
          )
          if (outcome !== 'no nonce') expect(sheet).toHaveBeenCalledWith({ requestedScopes: ['EMAIL'], nonce })
          expect(calls.find(({ path }) => path === TOKEN)?.body).toEqual(
            signed ? { provider: 'apple', process: 'login', token: { id_token: 'the-token' } } : undefined
          )
          expect(proving.settled.mock.calls.length > 0).toBe(outcome === 'proved')
          const error = screen.queryByTestId('prove-with-apple-error')?.props.children
          if (outcome === 'proved' || outcome === 'closed the sheet') expect(error).toBeUndefined()
          else if (signed) expect(error).toBe(said(outcome as Refused, details, 'proveWithAppleError'))
          else expect(error).toBe(i18n.t('proveWithAppleError'))
          await view.unmount()
        }
      ),
      {
        examples: [
          ['nonce-1234', 'proved', { message: 'Nope.', code: 'x' }],
          ['nonce-1234', 'closed the sheet', { message: 'Nope.', code: 'x' }],
          ['nonce-1234', 'sheet failed', { message: 'Nope.', code: 'x' }],
          ['nonce-1234', 'no nonce', { message: 'Nope.', code: 'x' }],
          ['nonce-1234', 'refused about a field', { message: 'Nope.', code: 'x' }],
          ['nonce-1234', 'refused about nothing', { message: 'Nope.', code: 'x' }],
          ['nonce-1234', 'too many requests', { message: 'Nope.', code: 'x', retryAfter: 5 }],
        ],
      }
    )
  })
})
