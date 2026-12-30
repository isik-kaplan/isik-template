import { ProveWithSecondFactor } from '@/components/ProveWithSecondFactor'

import i18n from '@/lib/i18n'

import { forgetNavigation, proving } from '../../support/navigation'
import {
  REFUSED,
  type RefusalDetails,
  type Refused,
  held,
  json,
  ok,
  refusal,
  refusalDetails,
  said,
  serve,
} from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Passkey } from 'react-native-passkey'

jest.mock('react-native-passkey', () => ({ Passkey: { isSupported: jest.fn(), get: jest.fn() } }))
const isSupported = Passkey.isSupported as jest.Mock
const sheet = Passkey.get as jest.Mock
const WEBAUTHN = '/v0/app/auth/webauthn/reauthenticate'
const OPTIONS = (challenge: string) => ok({ request_options: { publicKey: { challenge } } })
type Picked = 'credential' | 'cancelled' | 'failed' | 'no challenge'

const AUTHENTICATORS = '/v0/app/account/authenticators'
const kinds = fc.uniqueArray(fc.constantFrom('totp', 'recovery_codes', 'webauthn'), { maxLength: 3 })

describe('proving it is them with a second factor', () => {
  it('offers what they have: the code field for an app or recovery codes, a passkey where the device takes one', async () => {
    await fc.assert(
      fc.asyncProperty(kinds, fc.boolean(), async (types, supported) => {
        isSupported.mockReturnValue(supported)
        serve(() => ok(types.map((type) => ({ type }))))
        const view = await render(<ProveWithSecondFactor />)
        const codes = types.includes('totp') || types.includes('recovery_codes')
        const passkey = types.includes('webauthn') && supported
        await waitFor(() => expect(Boolean(screen.queryByTestId('prove-second-factor-input'))).toBe(codes))
        await waitFor(() => expect(Boolean(screen.queryByTestId('prove-passkey'))).toBe(passkey))
        await view.unmount()
      }),
      {
        examples: [
          [['recovery_codes'], false],
          [['webauthn'], true],
          [['webauthn'], false],
          [[], true],
        ],
      }
    )
  })

  it('goes back only once the code proves it, and otherwise says why', async () => {
    await fc.assert(
      fc.asyncProperty(
        kinds,
        fc.stringMatching(/^[a-z0-9]{6,8}$/),
        fc.constantFrom('', ' '),
        fc.constantFrom<'proved' | Refused>('proved', ...REFUSED),
        refusalDetails,
        async (types, code, pad, outcome, details) => {
          forgetNavigation()
          isSupported.mockReturnValue(false)
          const calls = serve(({ path }) => {
            if (path === AUTHENTICATORS) return ok(types.map((type) => ({ type })))
            return outcome === 'proved' ? ok({}) : refusal(outcome, details)
          })
          const view = await render(<ProveWithSecondFactor />)
          await waitFor(() => expect(calls).toHaveLength(1))
          const codes = types.includes('totp') || types.includes('recovery_codes')
          await waitFor(() => expect(Boolean(screen.queryByTestId('prove-second-factor-input'))).toBe(codes))
          if (codes) {
            await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), `${pad}${code}${pad}`)
            await fireEvent.press(screen.getByTestId('prove-second-factor-submit'))
            await waitFor(() => expect(calls).toHaveLength(2))
            expect(calls[1]).toMatchObject({ method: 'POST', path: '/v0/app/auth/2fa/reauthenticate', body: { code } })
            if (outcome === 'proved') {
              await waitFor(() => expect(proving.settled).toHaveBeenCalledTimes(1))
            } else {
              await waitFor(() =>
                expect(screen.getByTestId('prove-second-factor-error').props.children).toBe(
                  said(outcome, details, 'proveSecondFactorError')
                )
              )
              expect(proving.settled).not.toHaveBeenCalled()
            }
          }
          await view.unmount()
        }
      ),
      // Offered and every outcome, whatever the seed draws.
      {
        examples: (['proved', ...REFUSED] as const).map(
          (outcome): [string[], string, string, 'proved' | Refused, RefusalDetails] => [
            ['totp'],
            '123456',
            ' ',
            outcome,
            { message: 'No.', code: 'no', retryAfter: 3 },
          ]
        ),
      }
    )
  })

  it('goes back only once the passkey the sheet gives for the fresh challenge proves it, and otherwise says why', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9_-]{16,43}$/),
        fc.constantFrom<Picked>('credential', 'cancelled', 'failed', 'no challenge'),
        fc.constantFrom<'proved' | Refused>('proved', ...REFUSED),
        refusalDetails,
        async (nonce, picked, outcome, details) => {
          forgetNavigation()
          isSupported.mockReturnValue(true)
          const credential = { id: nonce, type: 'public-key' }
          sheet.mockReset()
          if (picked === 'credential') sheet.mockResolvedValue(credential)
          else if (picked === 'cancelled') sheet.mockRejectedValue({ error: 'UserCancelled', message: 'no' })
          else sheet.mockRejectedValue({ error: 'NotSupported', message: 'no' })
          const calls = serve(({ method, path }) => {
            if (path === AUTHENTICATORS) return ok([{ type: 'webauthn' }])
            if (method === 'GET')
              return picked === 'no challenge' ? json(400, { status: 400, errors: [] }) : OPTIONS(nonce)
            return outcome === 'proved' ? ok({}) : refusal(outcome, details)
          })
          const view = await render(<ProveWithSecondFactor />)
          await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
          await fireEvent.press(screen.getByTestId('prove-passkey'))
          await waitFor(() => expect(screen.getByTestId('prove-passkey').props.accessibilityState.disabled).toBe(false))
          if (picked === 'no challenge') expect(sheet).not.toHaveBeenCalled()
          else expect(sheet).toHaveBeenCalledWith({ challenge: nonce })
          const posts = calls.filter(({ method }) => method === 'POST')
          const error = screen.queryByTestId('prove-second-factor-error')?.props.children
          if (picked !== 'credential') {
            expect(posts).toEqual([])
            expect(error).toBe(picked === 'cancelled' ? undefined : i18n.t('provePasskeyError'))
          } else {
            expect(posts).toEqual([expect.objectContaining({ path: WEBAUTHN, body: { credential } })])
            if (outcome === 'proved') {
              expect(proving.settled).toHaveBeenCalledTimes(1)
              expect(error).toBeUndefined()
            } else {
              expect(error).toBe(said(outcome, details, 'provePasskeyError'))
              expect(proving.settled).not.toHaveBeenCalled()
            }
          }
          await view.unmount()
        }
      ),
      {
        // Every sheet outcome and every answer, whatever the seed draws.
        examples: [
          ...(['cancelled', 'failed', 'no challenge'] as const).map((picked) => [picked, 'proved'] as const),
          ...(['proved', ...REFUSED] as const).map((outcome) => ['credential', outcome] as const),
        ].map(([picked, outcome]): [string, Picked, 'proved' | Refused, RefusalDetails] => [
          'aaaaaaaaaaaaaaaa',
          picked,
          outcome,
          { message: 'No.', code: 'no', retryAfter: 3 },
        ]),
      }
    )
  })

  it('heeds nothing it hears after it has gone', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('list', 'proof', 'challenge', 'sheet', 'failed sheet', 'passkey proof'),
        async (late) => {
          forgetNavigation()
          isSupported.mockReturnValue(true)
          const answer = held<Response>()
          const picking = held<boolean>()
          sheet.mockReset().mockImplementation(async () => {
            const fine = late === 'sheet' || late === 'failed sheet' ? await picking.promise : true
            if (!fine) throw new Error('no')
            return { id: 'k' }
          })
          const calls = serve(({ method, path }) => {
            if (path === AUTHENTICATORS)
              return late === 'list' ? answer.promise : ok([{ type: 'totp' }, { type: 'webauthn' }])
            if (method === 'GET') return late === 'challenge' ? answer.promise : OPTIONS('c')
            return late === 'proof' || late === 'passkey proof' ? answer.promise : ok({})
          })
          const view = await render(<ProveWithSecondFactor />)
          if (late === 'proof') {
            await waitFor(() => expect(screen.getByTestId('prove-second-factor-input')).toBeTruthy())
            await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), '123456')
            // Not awaited: fireEvent's act() would wait on the held answer, and keep waitFor from looking meanwhile.
            fireEvent.press(screen.getByTestId('prove-second-factor-submit'))
          } else if (late !== 'list') {
            await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
            fireEvent.press(screen.getByTestId('prove-passkey'))
          }
          const asked = { list: 1, proof: 2, challenge: 2, sheet: 2, 'failed sheet': 2, 'passkey proof': 3 }[late] ?? 0
          for (let turn = 0; turn < 50 && calls.length < asked; turn++) await new Promise((s) => setTimeout(s, 10))
          expect(calls.length).toBe(asked)
          await new Promise((settle) => setTimeout(settle, 0))
          await view.unmount()
          await new Promise((settle) => setTimeout(settle, 0))
          const answers: Record<string, () => Response> = {
            list: () => ok([{ type: 'totp' }]),
            challenge: () => OPTIONS('c'),
          }
          answer.release((answers[late] ?? (() => ok({})))())
          picking.release(late === 'sheet')
          await new Promise((settle) => setTimeout(settle, 10))
          expect(proving.settled).not.toHaveBeenCalled()
          // Gone before the challenge or the sheet answered, it opens nothing and sends nothing further.
          if (late === 'challenge') expect(sheet).not.toHaveBeenCalled()
          if (late === 'sheet' || late === 'failed sheet')
            expect(calls.filter(({ method }) => method === 'POST')).toEqual([])
        }
      ),
      // Every moment it can go at, whatever the draws.
      { examples: [['list'], ['proof'], ['challenge'], ['sheet'], ['failed sheet'], ['passkey proof']] }
    )
  })
})
