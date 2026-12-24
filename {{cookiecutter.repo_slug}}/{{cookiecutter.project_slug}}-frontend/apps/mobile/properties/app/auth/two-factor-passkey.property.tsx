import TwoFactor from '@/app/two-factor'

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
import { kept } from '../../support/store'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Passkey } from 'react-native-passkey'

jest.mock('react-native-passkey', () => ({ Passkey: { isSupported: jest.fn(), get: jest.fn() } }))
const isSupported = Passkey.isSupported as jest.Mock
const sheet = Passkey.get as jest.Mock

const SESSION = '/v0/app/auth/session'
const WEBAUTHN = '/v0/app/auth/webauthn/authenticate'
const pending = (types: string[]) =>
  json(401, { status: 401, data: { flows: [{ id: 'mfa_authenticate', is_pending: true, types }] }, meta: {} })
const factors = fc.uniqueArray(fc.constantFrom('totp', 'recovery_codes', 'webauthn'), { maxLength: 3 })
const challenge = fc.stringMatching(/^[A-Za-z0-9_-]{16,43}$/)
type Picked = 'credential' | 'cancelled' | 'failed' | 'no challenge'

// Lets the session read and the challenge answer, outside any act() a press left open.
const turns = () => new Promise((settle) => setTimeout(settle, 0))

describe('the two-factor screen, with a passkey', () => {
  it('offers one exactly when the device has passkeys and the sign-in takes them', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), fc.option(factors, { nil: null }), async (supported, types) => {
        isSupported.mockReturnValue(supported)
        // null: no sign-in is pending at all.
        const session = () => (types ? pending(types) : json(200, { status: 200, data: {}, meta: {} }))
        const sent = allauth(({ path }) => (path === SESSION ? session() : json(500, {})))
        const view = await render(<TwoFactor />)
        await waitFor(() => expect(sent.length).toBe(supported ? 1 : 0))
        await waitFor(() =>
          expect(Boolean(view.queryByTestId('two-factor-passkey'))).toBe(supported && !!types?.includes('webauthn'))
        )
        await view.unmount()
      }),
      {
        examples: [
          [true, ['webauthn']],
          [true, ['totp']],
          [true, null],
          [false, ['webauthn']],
        ],
      }
    )
  })

  it('signs in with what the sheet gives for the fresh challenge, and otherwise says why not', async () => {
    await fc.assert(
      fc.asyncProperty(
        challenge,
        fc.constantFrom<Picked>('credential', 'cancelled', 'failed', 'no challenge'),
        fc.constantFrom(...OUTCOMES),
        said,
        async (nonce, picked, outcome: Outcome, s) => {
          forgetNavigation()
          kept.clear()
          isSupported.mockReturnValue(true)
          const credential = { id: nonce, type: 'public-key' }
          sheet.mockReset()
          if (picked === 'credential') sheet.mockResolvedValue(credential)
          else if (picked === 'cancelled') sheet.mockRejectedValue({ error: 'UserCancelled', message: 'no' })
          else sheet.mockRejectedValue({ error: 'NotSupported', message: 'no' })
          const sent = allauth(({ method, path }) => {
            if (path === SESSION) return pending(['webauthn'])
            if (path === WEBAUTHN && method === 'GET') {
              if (picked === 'no challenge') return json(400, { status: 400, errors: [] })
              return json(200, { status: 200, data: { request_options: { publicKey: { challenge: nonce } } } })
            }
            return answerFor(outcome, s)
          })
          const view = await render(<TwoFactor />)
          await waitFor(() => expect(view.getByTestId('two-factor-passkey')).toBeTruthy())
          await fireEvent.press(view.getByTestId('two-factor-passkey'))
          await waitFor(() =>
            expect(view.getByTestId('two-factor-passkey').props.accessibilityState.disabled).toBe(false)
          )
          if (picked === 'no challenge') expect(sheet).not.toHaveBeenCalled()
          else expect(sheet).toHaveBeenCalledWith({ challenge: nonce })
          const posts = sent.filter(({ method }) => method === 'POST')
          const error = view.queryByTestId('two-factor-error')?.props.children
          if (picked !== 'credential') {
            expect(posts).toEqual([])
            expect(error).toBe(picked === 'cancelled' ? undefined : t('twoFactorPasskeyError'))
          } else {
            expect(posts).toEqual([{ method: 'POST', path: WEBAUTHN, body: { credential } }])
            if (outcome === 'signed in') {
              expect(navigation.replace).toHaveBeenCalledWith('/(authenticated)/home')
              expect(error).toBeUndefined()
            } else {
              expect(error).toBe(waitMessage(outcome, s) ?? refusalMessage(outcome, s) ?? t('twoFactorPasskeyError'))
              expect(navigation.replace).not.toHaveBeenCalled()
            }
          }
          await view.unmount()
        }
      ),
      {
        // Every sheet outcome and every answer, whatever the seed draws.
        examples: [
          ...(['cancelled', 'failed', 'no challenge'] as const).map((picked) => [picked, 'signed in'] as const),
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
      fc.asyncProperty(fc.constantFrom('session', 'challenge', 'sheet', 'answer', 'failed sheet'), async (late) => {
        forgetNavigation()
        isSupported.mockReturnValue(true)
        let release: (value: Response) => void = () => undefined
        const held = new Promise<Response>((settle) => (release = settle))
        let picked: (value: boolean) => void = () => undefined
        const picking = new Promise<boolean>((settle) => (picked = settle))
        sheet.mockReset().mockImplementation(async () => {
          const ok = late === 'sheet' || late === 'failed sheet' ? await picking : true
          if (!ok) throw new Error('no')
          return { id: 'k' }
        })
        const sent = allauth(({ method, path }) => {
          if (path === SESSION) return late === 'session' ? held : pending(['webauthn'])
          if (method === 'GET') {
            if (late === 'challenge') return held
            return json(200, { status: 200, data: { request_options: { publicKey: { challenge: 'c' } } } })
          }
          return late === 'answer'
            ? held
            : answerFor('signed in', { message: '', code: 'x', param: 'code', seconds: 1 })
        })
        const view = await render(<TwoFactor />)
        if (late !== 'session') {
          await waitFor(() => expect(view.getByTestId('two-factor-passkey')).toBeTruthy())
          // Not awaited: fireEvent's act() would wait on what is held, and keep waitFor from looking meanwhile.
          fireEvent.press(view.getByTestId('two-factor-passkey'))
        }
        const asked = { session: 1, challenge: 2, sheet: 2, 'failed sheet': 2, answer: 3 }[late] ?? 0
        for (let turn = 0; turn < 50 && sent.length < asked; turn++) await new Promise((s) => setTimeout(s, 10))
        await turns()
        await view.unmount()
        await turns()
        const answers: Record<string, () => Response> = {
          session: () => pending(['webauthn']),
          challenge: () => json(200, { status: 200, data: { request_options: { publicKey: { challenge: 'c' } } } }),
        }
        release(
          (answers[late] ?? (() => answerFor('signed in', { message: '', code: 'x', param: 'code', seconds: 1 })))()
        )
        picked(late === 'sheet')
        await turns()
        await turns()
        expect(navigation.replace).not.toHaveBeenCalled()
        // Gone before the sheet answered, it sends nothing further.
        if (late === 'sheet' || late === 'failed sheet')
          expect(sent.filter(({ method }) => method === 'POST')).toEqual([])
      }),
      // Each of them, whatever the seed draws.
      { examples: [['session'], ['challenge'], ['sheet'], ['answer'], ['failed sheet']] }
    )
  })
})
