import { PasskeySignIn } from '@/components/PasskeySignIn'

import {
  OUTCOMES,
  type Outcome,
  allauth,
  answerFor,
  json,
  refusalMessage,
  said,
  t,
  waitMessage,
} from '../../support/auth/allauth'
import { forgetNavigation, navigation } from '../../support/navigation'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Passkey } from 'react-native-passkey'

jest.mock('react-native-passkey', () => ({ Passkey: { isSupported: jest.fn(), get: jest.fn() } }))
const isSupported = Passkey.isSupported as jest.Mock
const sheet = Passkey.get as jest.Mock

const CONFIG = '/v0/app/config'
const LOGIN = '/v0/app/auth/webauthn/login'
const config = (enabled: unknown) =>
  json(200, {
    status: 200,
    data: { account: {}, mfa: { supported_types: ['webauthn'], passkey_login_enabled: enabled } },
  })
const OPTIONS = (challenge: string) =>
  json(200, { status: 200, data: { request_options: { publicKey: { challenge } } } })
const challenge = fc.stringMatching(/^[A-Za-z0-9_-]{16,43}$/)
type Picked = 'credential' | 'cancelled' | 'failed' | 'throttled' | 'no challenge'

const turns = () => new Promise((settle) => setTimeout(settle, 0))

describe('signing in with a passkey alone', () => {
  it('is offered exactly when the device has passkeys and the backend lets one sign in', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.boolean(),
        // Unreadable: an error answer; unreachable: no answer at all.
        fc.constantFrom(true, false, undefined, 'unreadable', 'unreachable'),
        async (supported, enabled) => {
          isSupported.mockReturnValue(supported)
          const sent = allauth(() => {
            if (enabled === 'unreachable') throw new TypeError('Network request failed')
            return enabled === 'unreadable' ? json(503, {}) : config(enabled)
          })
          const view = await render(<PasskeySignIn onError={jest.fn()} />)
          await waitFor(() => expect(sent.length).toBe(supported ? 1 : 0))
          await turns()
          expect(Boolean(view.queryByTestId('login-passkey'))).toBe(supported && enabled === true)
          await view.unmount()
        }
      ),
      {
        examples: [
          [true, true],
          [true, false],
          [true, undefined],
          [true, 'unreadable'],
          [true, 'unreachable'],
          [false, true],
        ],
      }
    )
  })

  it('signs in with what the sheet gives for the fresh challenge, and otherwise says why not', async () => {
    await fc.assert(
      fc.asyncProperty(
        challenge,
        fc.constantFrom<Picked>('credential', 'cancelled', 'failed', 'throttled', 'no challenge'),
        fc.constantFrom(...OUTCOMES),
        said,
        async (nonce, picked, outcome: Outcome, s) => {
          forgetNavigation()
          isSupported.mockReturnValue(true)
          const credential = { id: nonce, type: 'public-key' }
          sheet.mockReset()
          if (picked === 'credential') sheet.mockResolvedValue(credential)
          else if (picked === 'cancelled') sheet.mockRejectedValue({ error: 'UserCancelled', message: 'no' })
          else sheet.mockRejectedValue({ error: 'NotSupported', message: 'no' })
          const sent = allauth(({ method, path }) => {
            if (path === CONFIG) return config(true)
            if (path === LOGIN && method === 'GET') {
              if (picked === 'throttled') return json(429, { status: 429 })
              return picked === 'no challenge' ? json(400, { status: 400, errors: [] }) : OPTIONS(nonce)
            }
            return answerFor(outcome, s)
          })
          const onError = jest.fn()
          const view = await render(<PasskeySignIn onError={onError} />)
          await waitFor(() => expect(view.getByTestId('login-passkey')).toBeTruthy())
          await fireEvent.press(view.getByTestId('login-passkey'))
          await waitFor(() => expect(view.getByTestId('login-passkey').props.accessibilityState.disabled).toBe(false))

          const posts = sent.filter(({ method }) => method === 'POST')
          const last = onError.mock.calls.at(-1)?.[0]
          expect(onError).toHaveBeenNthCalledWith(1, undefined)
          if (picked !== 'credential') {
            expect(posts).toEqual([])
            expect(sheet).toHaveBeenCalledTimes(picked === 'cancelled' || picked === 'failed' ? 1 : 0)
            const why = { throttled: t('tooManyRequests'), cancelled: undefined } as Record<string, string | undefined>
            expect(last).toBe(picked in why ? why[picked] : t('loginPasskeyError'))
            expect(navigation.replace).not.toHaveBeenCalled()
          } else {
            expect(sheet).toHaveBeenCalledWith({ challenge: nonce })
            expect(posts).toEqual([{ method: 'POST', path: LOGIN, body: { credential } }])
            if (outcome === 'signed in') {
              expect(navigation.replace).toHaveBeenCalledWith('/(authenticated)/home')
              expect(last).toBeUndefined()
            } else {
              expect(last).toBe(waitMessage(outcome, s) ?? refusalMessage(outcome, s) ?? t('loginPasskeyError'))
              expect(navigation.replace).not.toHaveBeenCalled()
            }
          }
          await view.unmount()
        }
      ),
      {
        // Every sheet outcome and every answer, whatever the seed draws.
        examples: [
          ...(['cancelled', 'failed', 'throttled', 'no challenge'] as const).map(
            (picked) => [picked, 'signed in'] as const
          ),
          ...OUTCOMES.map((outcome) => ['credential', outcome] as const),
        ].map(([picked, outcome]): [string, Picked, Outcome, typeof said extends fc.Arbitrary<infer S> ? S : never] => [
          'aaaaaaaaaaaaaaaa',
          picked,
          outcome,
          { message: 'No.', code: 'no', param: 'code', seconds: 5 },
        ]),
      }
    )
  })

  it('heeds nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('config', 'options', 'sheet', 'failed sheet', 'answer'), async (late) => {
        forgetNavigation()
        isSupported.mockReturnValue(true)
        let release: (value: Response) => void = () => undefined
        const held = new Promise<Response>((settle) => (release = settle))
        let picked: (value: boolean) => void = () => undefined
        const picking = new Promise<boolean>((settle) => (picked = settle))
        sheet.mockReset().mockImplementation(async () => {
          const fine = late === 'sheet' || late === 'failed sheet' ? await picking : true
          if (!fine) throw new Error('no')
          return { id: 'k' }
        })
        const sent = allauth(({ method, path }) => {
          if (path === CONFIG) return late === 'config' ? held : config(true)
          if (method === 'GET') return late === 'options' ? held : OPTIONS('c')
          return late === 'answer'
            ? held
            : answerFor('signed in', { message: '', code: 'x', param: 'code', seconds: 1 })
        })
        const onError = jest.fn()
        const view = await render(<PasskeySignIn onError={onError} />)
        if (late !== 'config') {
          await waitFor(() => expect(view.getByTestId('login-passkey')).toBeTruthy())
          // Not awaited: fireEvent's act() would wait on what is held, and keep waitFor from looking meanwhile.
          fireEvent.press(view.getByTestId('login-passkey'))
        }
        const asked = { config: 1, options: 2, sheet: 2, 'failed sheet': 2, answer: 3 }[late] ?? 0
        for (let turn = 0; turn < 50 && sent.length < asked; turn++) await new Promise((s) => setTimeout(s, 10))
        await turns()
        await view.unmount()
        await turns()
        onError.mockClear()
        const answers: Record<string, () => Response> = { config: () => config(true), options: () => OPTIONS('c') }
        release(
          (answers[late] ?? (() => answerFor('signed in', { message: '', code: 'x', param: 'code', seconds: 1 })))()
        )
        picked(late === 'sheet')
        await turns()
        await turns()
        expect(navigation.replace).not.toHaveBeenCalled()
        expect(onError).not.toHaveBeenCalled()
        if (late !== 'answer') expect(sent.filter(({ method }) => method === 'POST')).toEqual([])
      }),
      // Each of them, whatever the seed draws.
      { examples: [['config'], ['options'], ['sheet'], ['failed sheet'], ['answer']] }
    )
  })
})
