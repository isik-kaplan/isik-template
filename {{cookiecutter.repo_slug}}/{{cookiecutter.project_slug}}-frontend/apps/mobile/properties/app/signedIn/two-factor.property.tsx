import ProfileTwoFactor from '@/app/(authenticated)/profile/two-factor'
import i18n from '@/lib/i18n'
import { formatDay } from '@/lib/secondFactor'

import { forgetNavigation, navigation } from '../../support/navigation'
import {
  REFUSED,
  type Refused,
  SECOND_FACTOR_EXAMPLES,
  type SecondFactor,
  held,
  json,
  message,
  ok,
  refusal,
  refusalDetails,
  said,
  secondFactor,
  serve,
} from '../../support/signedIn/server'
import { kept } from '../../support/store'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Linking } from 'react-native'

const ME = '/v0/users/me/'
const CONFIG = '/v0/app/config'
const TOTP = '/v0/app/account/authenticators/totp'
const CODES = '/v0/app/account/authenticators/recovery-codes'

const secret = fc.stringMatching(/^[A-Z2-7]{16,32}$/)
const totpUrl = (key: string) => `otpauth://totp/Example:jane?secret=${key}`
const notSetUp = (key: string) => json(404, { status: 404, meta: { secret: key, totp_url: totpUrl(key) } })
const recoveryCodes = fc.array(fc.stringMatching(/^[a-z0-9]{8}$/), { maxLength: 10 })

type Failure = 'refused' | 'aborted'
const aborted = () => Object.assign(new Error('aborted'), { name: 'AbortError' })

// A setTimeout lets every fetch the screen started answer, so an absence is read after them, not before.
const settled = () => act(() => new Promise((settle) => setTimeout(settle, 0)))

describe('the two-factor setup screen', () => {
  it('states the requirement users/me gives, and offers sign-out exactly when they must enroll now', async () => {
    // Signing out goes ahead whatever became of forgetting this phone.
    const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    try {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(secondFactor, fc.constantFrom<Failure>('refused', 'aborted')),
          fc.constantFrom('no phone kept', 'forgotten', 'aborted'),
          async (me: SecondFactor | Failure, device) => {
            forgetNavigation()
            opened.mockClear()
            kept.clear()
            const calls = serve(({ method, path }) => {
              if (path === ME) {
                if (me === 'aborted') throw aborted()
                return me === 'refused' ? json(500, {}) : json(200, { id: 1, second_factor: me })
              }
              if (path === CONFIG) return ok({ mfa: { supported_types: [] } })
              if (path.startsWith('/v0/notifications/devices/')) {
                if (device === 'aborted') throw aborted()
                return new Response(null, { status: 204 })
              }
              if (method === 'DELETE') return json(401, { status: 401, meta: { is_authenticated: false } })
              return json(500, {})
            })
            const view = await render(<ProfileTwoFactor />)
            await waitFor(() => expect(calls.map((call) => call.path)).toEqual(expect.arrayContaining([ME, CONFIG])))
            await settled()
            const known = typeof me === 'object' ? me : undefined
            const mustEnroll = !!known?.required && !known.has && !known.required_from
            expect(!!screen.queryByTestId('profile-two-factor-required')).toBe(!!known?.required)
            if (known?.required) {
              expect(screen.getByTestId('profile-two-factor-required').props.children).toBe(
                i18n.t(
                  known.reason === 'policy' ? 'profileTwoFactorRequiredByPolicy' : 'profileTwoFactorRequiredBySetting'
                )
              )
              expect(screen.getByTestId('profile-two-factor-required-when').props.children).toBe(
                known.required_from
                  ? i18n.t('profileTwoFactorRequiredFrom', { date: formatDay(known.required_from, 'en') })
                  : i18n.t('profileTwoFactorRequiredNow')
              )
            }
            await fireEvent.press(screen.getByTestId('profile-two-factor-web-link'))
            expect(opened.mock.calls).toEqual([['http://test-project.test/profile/two-factor']])
            expect(!!screen.queryByTestId('profile-two-factor-logout')).toBe(mustEnroll)
            if (mustEnroll) {
              kept.set('session_token', 'a-token')
              if (device !== 'no phone kept') kept.set('push_device', 'a-device')
              await fireEvent.press(screen.getByTestId('profile-two-factor-logout'))
              await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/login'))
              expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: '/v0/app/auth/session' })
              expect(kept.has('session_token')).toBe(false)
            }
            await view.unmount()
          }
        ),
        {
          examples: [
            [SECOND_FACTOR_EXAMPLES[0], 'aborted'],
            [SECOND_FACTOR_EXAMPLES[0], 'no phone kept'],
            [SECOND_FACTOR_EXAMPLES[1], 'forgotten'],
            ['refused', 'forgotten'],
            ['aborted', 'forgotten'],
          ],
        }
      )
    } finally {
      opened.mockRestore()
    }
  })

  it('offers an authenticator app exactly when allauth lists TOTP among what it supports', async () => {
    const types = fc.subarray(['totp', 'recovery_codes', 'webauthn'])
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(types, fc.constantFrom('refused', 'aborted', 'no mfa')),
        secret,
        async (config, key) => {
          const calls = serve(({ path }) => {
            if (path === CONFIG) {
              if (config === 'aborted') throw aborted()
              if (config === 'refused') return json(500, {})
              return ok(config === 'no mfa' ? {} : { mfa: { supported_types: config } })
            }
            return path === TOTP ? notSetUp(key) : json(500, {})
          })
          const view = await render(<ProfileTwoFactor />)
          await waitFor(() => expect(calls.map((call) => call.path)).toContain(CONFIG))
          await settled()
          const offered = Array.isArray(config) && config.includes('totp')
          await waitFor(() => expect(!!screen.queryByTestId('profile-two-factor-secret')).toBe(offered))
          expect(calls.some((call) => call.path === TOTP)).toBe(offered)
          await view.unmount()
        }
      ),
      {
        examples: [
          [['totp'], 'JBSWY3DPEHPK3PXP'],
          [[], 'JBSWY3DPEHPK3PXP'],
          ['aborted', 'JBSWY3DPEHPK3PXP'],
          ['no mfa', 'JBSWY3DPEHPK3PXP'],
        ],
      }
    )
  })

  // One property per answer, so each is met in every run.
  it.each<'accepted' | 'reauthenticate' | Refused>(['accepted', 'reauthenticate', ...REFUSED])(
    'enrolls with the trimmed code when the backend accepts it, and otherwise keeps the form: %s',
    async (outcome) => {
      const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
      try {
        await fc.assert(
          fc.asyncProperty(
            secret,
            fc.stringMatching(/^[0-9]{6}$/),
            fc.constantFrom('', ' ', '  '),
            fc.option(recoveryCodes, { nil: undefined }),
            refusalDetails,
            async (key, code, pad, codes, details) => {
              forgetNavigation()
              opened.mockClear()
              const calls = serve(({ method, path }) => {
                if (path === CONFIG) return ok({ mfa: { supported_types: ['totp'] } })
                if (path === CODES) return codes ? ok({ unused_codes: codes }) : json(500, {})
                if (path !== TOTP) return json(500, {})
                if (method === 'GET') return notSetUp(key)
                if (outcome === 'accepted') return ok({ type: 'totp' })
                if (outcome === 'reauthenticate') {
                  return json(401, { status: 401, data: { flows: [{ id: 'reauthenticate' }] }, meta: {} })
                }
                return refusal(outcome, details)
              })
              const view = await render(<ProfileTwoFactor />)
              await waitFor(() => expect(screen.getByTestId('profile-two-factor-secret').props.children).toBe(key))
              await fireEvent.press(screen.getByTestId('profile-two-factor-open-app'))
              expect(opened.mock.calls).toEqual([[totpUrl(key)]])
              await fireEvent.changeText(screen.getByTestId('profile-two-factor-code'), `${pad}${code}${pad}`)
              await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
              const posts = () => calls.filter((call) => call.method === 'POST')
              await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ path: TOTP, body: { code } })]))
              if (outcome === 'accepted') {
                await waitFor(() => expect(screen.getByTestId('profile-two-factor-continue')).toBeTruthy())
                expect(screen.getByTestId('profile-two-factor-on')).toBeTruthy()
                expect(screen.queryByTestId('profile-two-factor-code')).toBeNull()
                if (codes?.length) {
                  expect(screen.getByTestId('profile-two-factor-codes').props.children).toBe(codes.join('\n'))
                } else {
                  expect(screen.getByTestId('profile-two-factor-codes-hidden')).toBeTruthy()
                }
                await fireEvent.press(screen.getByTestId('profile-two-factor-continue'))
                expect(navigation.replace.mock.calls).toEqual([['/(authenticated)/home']])
              } else {
                await waitFor(() => expect(screen.getByText(i18n.t('profileTwoFactorActivate'))).toBeTruthy())
                expect(screen.getByTestId('profile-two-factor-code').props.value).toBe(`${pad}${code}${pad}`)
                expect(navigation.push.mock.calls).toEqual(outcome === 'reauthenticate' ? [['/prove']] : [])
                if (outcome === 'reauthenticate') expect(screen.queryByTestId('profile-two-factor-error')).toBeNull()
                else {
                  expect(screen.getByTestId('profile-two-factor-error').props.children).toBe(
                    said(outcome, details, 'profileTwoFactorCodeError')
                  )
                }
              }
              await view.unmount()
            }
          ),
          {
            examples: [
              ['JBSWY3DPEHPK3PXP', '123456', ' ', ['aaaa1111'], { message: 'No.', code: 'bad' }],
              ['JBSWY3DPEHPK3PXP', '123456', '', [], { message: 'No.', code: 'bad' }],
              ['JBSWY3DPEHPK3PXP', '123456', '', undefined, { message: 'No.', code: 'bad', param: 'code' }],
            ],
          }
        )
      } finally {
        opened.mockRestore()
      }
    }
  )

  it('shows the recovery codes on request once it is on, and only those allauth still shows', async () => {
    await fc.assert(
      fc.asyncProperty(fc.option(recoveryCodes, { nil: undefined }), async (codes) => {
        forgetNavigation()
        serve(({ path }) => {
          if (path === CONFIG) return ok({ mfa: { supported_types: ['totp'] } })
          if (path === TOTP) return ok({ type: 'totp' })
          if (path === CODES) return codes ? ok({ unused_codes: codes }) : json(500, {})
          return json(500, {})
        })
        const view = await render(<ProfileTwoFactor />)
        await waitFor(() => expect(screen.getByTestId('profile-two-factor-show-codes')).toBeTruthy())
        expect(screen.queryByTestId('profile-two-factor-code')).toBeNull()
        await fireEvent.press(screen.getByTestId('profile-two-factor-show-codes'))
        if (codes?.length) {
          await waitFor(() =>
            expect(screen.getByTestId('profile-two-factor-codes').props.children).toBe(codes.join('\n'))
          )
        } else {
          await waitFor(() => expect(screen.getByTestId('profile-two-factor-codes-hidden')).toBeTruthy())
        }
        // Only a fresh enrollment goes on home: someone who already had it came here themselves.
        expect(screen.queryByTestId('profile-two-factor-continue')).toBeNull()
        await view.unmount()
      }),
      { examples: [[['aaaa1111']], [[]], [undefined]] }
    )
  })

  it("says it can't be set up when allauth refuses, in allauth's words when it gives any", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.option(message, { nil: undefined }),
        fc.constantFrom(400, 409, 500),
        async (reason, status) => {
          serve(({ path }) => {
            if (path === CONFIG) return ok({ mfa: { supported_types: ['totp'] } })
            if (path === TOTP)
              return json(status, { status, ...(reason ? { errors: [{ message: reason, code: 'no' }] } : {}) })
            return json(500, {})
          })
          const view = await render(<ProfileTwoFactor />)
          await waitFor(() =>
            expect(screen.getByTestId('profile-two-factor-load-error').props.children).toBe(
              reason ?? i18n.t('profileTwoFactorLoadError')
            )
          )
          expect(screen.queryByTestId('profile-two-factor-code')).toBeNull()
          await view.unmount()
        }
      ),
      {
        examples: [
          ['Verify first.', 409],
          [undefined, 500],
        ],
      }
    )
  })

  // One property per answer that comes late.
  it.each([ME, CONFIG, TOTP])('shows nothing it hears after the screen has gone: %s', async (late) => {
    await fc.assert(
      fc.asyncProperty(secondFactor, secret, async (drawn, key) => {
        const answer = held<void>()
        const calls = serve(({ path }) => {
          const now = () => {
            if (path === ME) return json(200, { id: 1, second_factor: drawn })
            if (path === CONFIG) return ok({ mfa: { supported_types: ['totp'] } })
            return path === TOTP ? notSetUp(key) : json(500, {})
          }
          return path === late ? answer.promise.then(now) : now()
        })
        const view = await render(<ProfileTwoFactor />)
        await waitFor(() => expect(calls.map((call) => call.path)).toContain(late))
        await view.unmount()
        answer.release()
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('profile-two-factor-secret')).toBeNull()
        expect(screen.queryByTestId('profile-two-factor-required')).toBeNull()
      })
    )
  })
})
