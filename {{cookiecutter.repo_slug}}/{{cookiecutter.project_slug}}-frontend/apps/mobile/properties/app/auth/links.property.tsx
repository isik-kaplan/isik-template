import PasswordReset from '@/app/auth/password-reset/[key]'
import VerifyEmail from '@/app/auth/verify-email/[key]'

import {
  OUTCOMES,
  type Outcome,
  allauth,
  answerFor,
  json,
  latch,
  password,
  refusalMessage,
  said,
  t,
  waitMessage,
} from '../../support/auth/allauth'
import { forgetNavigation, navigation, routeParams } from '../../support/navigation'
import { kept } from '../../support/store'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

// Every allauth answer, and the 503 a request that never got there comes back as.
const ANSWERS = [...OUTCOMES, 'unreachable'] as const
type Answer = (typeof ANSWERS)[number]
// The server's config, naming the shortest password it takes; null while it asks for no length.
const minimum = (length: number | null) =>
  json(200, { status: 200, data: { account: { is_open_for_signup: true, password_min_length: length } } })
const key = fc.stringMatching(/^[A-Za-z0-9-]{4,40}$/)

const reply = (answer: Answer, s: Parameters<typeof answerFor>[1]) =>
  answer === 'unreachable' ? json(503, { unreachable: true }) : answerFor(answer, s)

// Where a taken link leads, or undefined when it was refused.
function destination(answer: Answer): string | undefined {
  const went: Partial<Record<Answer, string>> = {
    'signed in': '/(authenticated)/home',
    verify_email: '/login',
    verify_phone: '/verify-phone',
    mfa_authenticate: '/two-factor',
    'refused without a list': '/login',
  }
  return went[answer]
}

function refusal(answer: Answer, s: Parameters<typeof answerFor>[1], fallback: string): string {
  return waitMessage(answer as Outcome, s) ?? fallback
}

describe('the password-reset link', () => {
  it.each(ANSWERS)('sets the typed password with the link key, then goes on or says why not: %s', async (answer) => {
    await fc.assert(
      fc.asyncProperty(key, password, said, async (linkKey, typed, s) => {
        forgetNavigation()
        kept.clear()
        routeParams.current = { key: linkKey }
        const gate = latch()
        const sent = allauth(async ({ path }) => {
          if (path.endsWith('/config')) return minimum(12)
          await gate.shut
          return reply(answer, s)
        })
        const view = await render(<PasswordReset />)
        await fireEvent.changeText(view.getByTestId('password-input'), typed)
        await fireEvent.changeText(view.getByTestId('password-again-input'), typed)
        void fireEvent.press(view.getByTestId('password-reset-submit'))
        await waitFor(() =>
          expect(view.getByTestId('password-reset-submit-label').props.children).toBe(t('resetPasswordSubmitting'))
        )
        gate.open()
        const where = destination(answer)
        if (where) {
          await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(where))
          expect(view.queryByTestId('password-reset-error')).toBeNull()
        } else {
          const fallback = refusalMessage(answer as Outcome, s) ?? t('resetPasswordError')
          await waitFor(() =>
            expect(view.getByTestId('password-reset-error').props.children).toBe(refusal(answer, s, fallback))
          )
          expect(navigation.replace).not.toHaveBeenCalled()
        }
        expect(sent).toEqual([
          { method: 'GET', path: '/v0/app/config', body: undefined },
          { method: 'POST', path: '/v0/app/auth/password/reset', body: { key: linkKey, password: typed } },
        ])
        await view.unmount()
      })
    )
  })

  it('asks the server nothing for a password too short or typed differently the second time', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.record({ typed: fc.stringMatching(/^[a-z]{0,11}$/), again: fc.constant(null) }),
          fc.record({ typed: password, again: password })
        ),
        async ({ typed, again }) => {
          fc.pre(again !== typed)
          forgetNavigation()
          routeParams.current = { key: 'a-key' }
          const sent = allauth(() => minimum(12))
          const view = await render(<PasswordReset />)
          await fireEvent.changeText(view.getByTestId('password-input'), typed)
          await fireEvent.changeText(view.getByTestId('password-again-input'), again ?? typed)
          await fireEvent.press(view.getByTestId('password-reset-submit'))
          expect(view.getByTestId('password-reset-error').props.children).toBe(
            typed.length < 12 ? t('resetPasswordTooShort', { count: 12 }) : t('profilePasswordMismatch')
          )
          expect(sent.map(({ path }) => path)).toEqual(['/v0/app/config'])
          expect(view.getByTestId('login-link').props.accessibilityHint).toBe('/login')
          await view.unmount()
        }
      )
    )
  })

  it('refuses a password only for being shorter than the server said, and none while it said nothing', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.option(fc.integer({ min: 1, max: 20 })),
        fc.integer({ min: 0, max: 24 }),
        fc.boolean(),
        async (least, length, answered) => {
          forgetNavigation()
          routeParams.current = { key: 'a-key' }
          const sent = allauth(({ path }) => {
            if (!path.endsWith('/config')) return json(200, { status: 200, meta: { is_authenticated: true } })
            return answered ? minimum(least) : json(503, { unreachable: true })
          })
          const view = await render(<PasswordReset />)
          await waitFor(() => expect(sent).toHaveLength(1))
          const typed = 'a'.repeat(length)
          await fireEvent.changeText(view.getByTestId('password-input'), typed)
          await fireEvent.changeText(view.getByTestId('password-again-input'), typed)
          await fireEvent.press(view.getByTestId('password-reset-submit'))
          if (answered && least !== null && length < least) {
            expect(view.getByTestId('password-reset-error').props.children).toBe(
              t('resetPasswordTooShort', { count: least })
            )
            expect(sent).toHaveLength(1)
          } else await waitFor(() => expect(sent).toHaveLength(2))
          await view.unmount()
        }
      ),
      // The length asked for, one short of it, no rule and no answer: the cases the draws may miss.
      {
        examples: [
          [12, 12, true],
          [12, 11, true],
          [null, 0, true],
          [12, 0, false],
        ],
      }
    )
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('sends anybody who reaches it back to log in when nobody signs in with a password', async () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'true'
    try {
      await fc.assert(
        fc.asyncProperty(key, async (linkKey) => {
          routeParams.current = { key: linkKey }
          const view = await render(<PasswordReset />)
          expect(view.getByTestId('redirect').props.accessibilityHint).toBe('/login')
          expect(view.queryByTestId('password-input')).toBeNull()
          await view.unmount()
        })
      )
    } finally {
      process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
    }
  })
{%- endif %}
})

describe('the email confirmation link', () => {
  it.each(ANSWERS)('confirms with the link key on a press, then goes on or says why not: %s', async (answer) => {
    await fc.assert(
      fc.asyncProperty(key, said, async (linkKey, s) => {
        forgetNavigation()
        kept.clear()
        routeParams.current = { key: linkKey }
        const gate = latch()
        const sent = allauth(async () => {
          await gate.shut
          return reply(answer, s)
        })
        const view = await render(<VerifyEmail />)
        // Opening the link confirms nothing: a mail scanner opens links too.
        expect(sent).toEqual([])
        void fireEvent.press(view.getByTestId('verify-email-submit'))
        await waitFor(() =>
          expect(view.getByTestId('verify-email-submit-label').props.children).toBe(t('verifyEmailSubmitting'))
        )
        gate.open()
        const where = destination(answer)
        if (where) {
          await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(where))
        } else {
          await waitFor(() =>
            expect(view.getByTestId('verify-email-error').props.children).toBe(
              refusal(answer, s, t('verifyEmailError'))
            )
          )
          expect(navigation.replace).not.toHaveBeenCalled()
        }
        expect(sent).toEqual([{ method: 'POST', path: '/v0/app/auth/email/verify', body: { key: linkKey } }])
        expect(view.getByTestId('login-link').props.accessibilityHint).toBe('/login')
        await view.unmount()
      })
    )
  })
})
