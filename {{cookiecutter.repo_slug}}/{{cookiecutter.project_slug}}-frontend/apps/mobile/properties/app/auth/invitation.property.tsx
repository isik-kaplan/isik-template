import { InvitedAsNotice } from '@/components/InvitedAsNotice'

import AddressCode from '@/app/address-code'
import InvitationScreen from '@/app/auth/invitation/[token]'
{%- if cookiecutter.social_login != "excluded" %}
import CompleteSignup from '@/app/complete-signup'
{%- endif %}
import Login from '@/app/login'
import Signup from '@/app/signup'
{%- if cookiecutter.phone != "excluded" %}
import VerifyPhone from '@/app/verify-phone'
{%- endif %}
import { useInvitedAs } from '@/lib/useInvitedAs'

import { handle, t } from '../../support/auth/allauth'
import { forgetNavigation, navigation, routeParams } from '../../support/navigation'
import { type Call, type Drawn, day, email, json, serve } from '../../support/signedIn/server'
import { kept } from '../../support/store'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const token = fc.stringMatching(/^[A-Za-z0-9_-]{8,43}$/)
const invitation = fc.record({
  kind: fc.constantFrom('personal', 'link'),
  invited_by: fc.option(fc.stringMatching(/^[A-Z][a-z]{1,9}$/), { nil: null }),
  grants_is_staff: fc.boolean(),
  grants_is_superuser: fc.boolean(),
  grants_groups: fc.uniqueArray(handle, { maxLength: 2 }),
  grants_permissions: fc.uniqueArray(handle, { maxLength: 2 }),
  strict_to_email: fc.boolean(),
  email: fc.option(email, { nil: null }),
  expires_at: fc.option(day, { nil: null }),
})
type Invitation = Drawn<typeof invitation>

const signedOut = () => json(401, { status: 401, meta: { is_authenticated: false } })
const signedIn = () => json(200, { status: 200, data: { user: { id: 1 } }, meta: { is_authenticated: true } })

// The backend as the screen meets it: allauth's session, the invitation, and its decline.
function backend(seen: Invitation | null, { authenticated = false, declined = 204 } = {}): Call[] {
  return serve(({ method, path }) => {
    if (path === '/v0/app/auth/session') return authenticated ? signedIn() : signedOut()
    if (method === 'POST') return new Response(null, { status: declined })
    return seen ? json(200, seen) : json(404, { detail: 'Gone.' })
  })
}

function described(seen: Invitation) {
  let rank: string[] = []
  if (seen.grants_is_superuser) rank = [t('invitationAsSuperuser')]
  else if (seen.grants_is_staff) rank = [t('invitationAsStaff')]
  const gives = [
    ...rank,
    ...seen.grants_groups.map((name) => t('invitationGroup', { name })),
    ...seen.grants_permissions,
  ]
  const until =
    seen.expires_at && new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(seen.expires_at))
  return {
    heading: seen.invited_by ? t('invitationHeadingFrom', { name: seen.invited_by }) : t('invitationHeading'),
    gives: gives.length ? [t('invitationGives'), ...gives.map((line) => `• ${line}`)].join('\n') : null,
    address: seen.strict_to_email && seen.email ? t('invitationForAddress', { email: seen.email }) : null,
    until: until ? t('invitationUntil', { date: until }) : null,
  }
}

const signingUpAs = (address: string, name: string | null) =>
  name ? t('invitationSignUpFrom', { email: address, name }) : t('invitationSignUpAs', { email: address })

// The notice as signup shows it, over the invitation this phone carries.
function Carried() {
  const invited = useInvitedAs()
  return invited ? <InvitedAsNotice invited={invited} /> : null
}

const text = (view: Awaited<ReturnType<typeof render>>, id: string) => view.queryByTestId(id)?.props.children ?? null

describe('the invitation link', () => {
  it('says who invited them, as what, for which address and until when, or that it is gone', async () => {
    await fc.assert(
      fc.asyncProperty(token, fc.option(invitation, { nil: null }), async (link, seen) => {
        forgetNavigation()
        kept.clear()
        routeParams.current = { token: link }
        const calls = backend(seen)
        const view = await render(<InvitationScreen />)
        expect(view.getByTestId('login-link').props.accessibilityHint).toBe('/login')
        await waitFor(() => expect(view.queryByTestId('invitation-loading')).toBeNull())
        expect(calls.find((call) => call.path.startsWith('/v0/invitation-tokens/'))?.path).toBe(
          `/v0/invitation-tokens/${link}/`
        )
        if (seen === null) {
          expect(text(view, 'invitation-heading')).toBe(t('invitationGoneHeading'))
          expect(text(view, 'invitation-gone-message')).toBe(t('invitationGone'))
          expect(view.queryByTestId('invitation-accept')).toBeNull()
        } else {
          const shown = described(seen)
          expect(text(view, 'invitation-heading')).toBe(shown.heading)
          expect(text(view, 'invitation-gives')).toBe(shown.gives)
          expect(text(view, 'invitation-address')).toBe(shown.address)
          expect(text(view, 'invitation-until')).toBe(shown.until)
          // A join link asked nobody, so there is nothing to decline.
          expect(!!view.queryByTestId('invitation-decline')).toBe(seen.kind === 'personal')
        }
        expect(navigation.push).not.toHaveBeenCalled()
        await view.unmount()
      })
    )
  })

  it('carries an accepted invitation into signup, on every request until somebody is signed in', async () => {
    await fc.assert(
      fc.asyncProperty(token, invitation, fc.option(email, { nil: null }), async (link, seen, bound) => {
        forgetNavigation()
        kept.clear()
        routeParams.current = { token: link }
        backend(seen)
        const view = await render(<InvitationScreen />)
        await waitFor(() => expect(view.getByTestId('invitation-accept')).toBeTruthy())
        await fireEvent.press(view.getByTestId('invitation-accept'))
        await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/signup'))
        await view.unmount()

        // Signup asks what it carries: the token goes in a header, as there is no session yet to hold it.
        const calls = serve(() => json(200, { carried: true, email: bound, invited_by: seen.invited_by }))
        const notice = await render(<Carried />)
        await waitFor(() => expect(calls).toHaveLength(1))
        expect(calls[0]).toMatchObject({ method: 'GET', path: '/v0/invitation-tokens/carried/' })
        expect(calls[0].headers.get('X-Invitation-Token')).toBe(link)
        await waitFor(() =>
          expect(text(notice, 'invited-as-notice')).toBe(bound ? signingUpAs(bound, seen.invited_by) : null)
        )
        await notice.unmount()

        // Signed in, the invitation is spent: it goes with no request after that.
        backend(seen, { authenticated: true })
        const after = await render(<InvitationScreen />)
        await waitFor(() => expect(after.getByTestId('redirect').props.accessibilityHint).toBe('/(authenticated)/home'))
        await waitFor(() => expect(kept.has('invitation_token')).toBe(false))
        await after.unmount()
      })
    )
  })

  it('says it was declined once that goes through, or that the invitation is gone, keeping the answers', async () => {
    await fc.assert(
      fc.asyncProperty(
        token,
        invitation.map((seen) => ({ ...seen, kind: 'personal' })),
        fc.constantFrom(204, 404, 503),
        async (link, seen, status) => {
          forgetNavigation()
          kept.clear()
          routeParams.current = { token: link }
          const calls = backend(seen, { declined: status })
          const view = await render(<InvitationScreen />)
          await waitFor(() => expect(view.getByTestId('invitation-decline')).toBeTruthy())
          await fireEvent.press(view.getByTestId('invitation-decline'))
          if (status === 204) {
            await waitFor(() => expect(text(view, 'invitation-declined')).toBe(t('invitationDeclined')))
            expect(view.queryByTestId('invitation-accept')).toBeNull()
          } else {
            await waitFor(() => expect(text(view, 'invitation-error')).toBe(t('invitationGone')))
            expect(view.getByTestId('invitation-accept').props.accessibilityState.disabled).toBe(false)
          }
          expect(calls.filter((call) => call.method === 'POST').map((call) => call.path)).toEqual([
            `/v0/invitation-tokens/${link}/decline/`,
          ])
          expect(kept.has('invitation_token')).toBe(false)
          await view.unmount()
        }
      )
    )
  })

  it('names no address when the carried invitation binds none or cannot be read', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(200, 404, 503), async (status) => {
        serve(() => json(status, status === 200 ? { carried: false, email: null } : { detail: 'No.' }))
        const notice = await render(<Carried />)
        await new Promise((settle) => setTimeout(settle, 10))
        expect(notice.queryByTestId('invited-as-notice')).toBeNull()
        await notice.unmount()
      })
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(token, invitation, async (link, seen) => {
        routeParams.current = { token: link }
        let release: () => void = () => undefined
        const out = new Promise<void>((resolve) => (release = resolve))
        serve(async ({ path, method }) => {
          if (path === '/v0/app/auth/session') return signedOut()
          await out
          return method === 'POST' ? new Response(null, { status: 204 }) : json(200, seen)
        })
        const view = await render(<InvitationScreen />)
        await view.unmount()
        release()
        await new Promise((settle) => setTimeout(settle, 0))
        expect(view.queryByTestId('invitation-heading')).toBeNull()

        let carried: () => void = () => undefined
        const reading = new Promise<void>((resolve) => (carried = resolve))
        serve(async () => {
          await reading
          return json(200, { carried: true, email: 'held@example.com' })
        })
        const notice = await render(<Carried />)
        await notice.unmount()
        carried()
        await new Promise((settle) => setTimeout(settle, 10))
        expect(notice.queryByTestId('invited-as-notice')).toBeNull()

        // A decline still out when they leave is not shown either.
        let answer: () => void = () => undefined
        const declining = new Promise<void>((resolve) => (answer = resolve))
        const calls = serve(async ({ path, method }) => {
          if (path === '/v0/app/auth/session') return signedOut()
          if (method !== 'POST') return json(200, { ...seen, kind: 'personal' })
          await declining
          return new Response(null, { status: 204 })
        })
        const declined = await render(<InvitationScreen />)
        await waitFor(() => expect(declined.getByTestId('invitation-decline')).toBeTruthy())
        // Not awaited: fireEvent's act() would wait on the held answer.
        fireEvent.press(declined.getByTestId('invitation-decline'))
        for (let turn = 0; turn < 50 && !calls.some((call) => call.method === 'POST'); turn++) {
          await new Promise((settle) => setTimeout(settle, 10))
        }
        await declined.unmount()
        answer()
        await new Promise((settle) => setTimeout(settle, 10))
        expect(declined.queryByTestId('invitation-declined')).toBeNull()
      })
    )
  })
})

describe('the code an invited address is confirmed by', () => {
  const code = fc.stringMatching(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  const from = fc.option(fc.stringMatching(/^[A-Z][a-z]{1,9}$/), { nil: null })

  it('goes in with the right one, says why with any other, and can be mailed again while it may', async () => {
    await fc.assert(
      fc.asyncProperty(email, from, code, async (address, invited_by, typed) => {
        const body = invited_by
          ? t('addressCodeBodyFrom', { email: address, name: invited_by })
          : t('addressCodeBody', { email: address })
        for (const status of [200, 400, 409, 429]) {
          forgetNavigation()
          kept.clear()
          const calls = serve(({ method, path }) => {
            if (method === 'GET') return json(200, { status: 200, data: { email: address, invited_by } })
            if (path.endsWith('/resend')) return json(status, { status })
            if (status === 200) return signedIn()
            const errors = status === 400 ? { errors: [{ code: 'incorrect_code', message: 'Incorrect code.' }] } : {}
            return json(status, { status, ...errors })
          })
          const view = await render(<AddressCode />)
          await waitFor(() => expect(text(view, 'address-code-body')).toBe(body))

          await fireEvent.press(view.getByTestId('address-code-resend'))
          const refusedMail = status === 429 ? t('tooManyRequests') : t('addressCodeResendError')
          if (status === 200)
            await waitFor(() => expect(text(view, 'address-code-notice')).toBe(t('addressCodeResent')))
          else await waitFor(() => expect(text(view, 'address-code-error')).toBe(refusedMail))

          await fireEvent.changeText(view.getByTestId('address-code-input'), ` ${typed} `)
          await fireEvent.press(view.getByTestId('address-code-submit'))
          if (status === 200) {
            await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/(authenticated)/home'))
          } else {
            const said = { 400: 'Incorrect code.', 409: t('addressCodeOver'), 429: t('tooManyRequests') }[status]
            await waitFor(() => expect(text(view, 'address-code-error')).toBe(said))
          }
          expect(calls.filter((call) => call.method === 'POST').map((call) => call.path)).toEqual([
            '/v0/app/auth/email/verify/resend',
            '/v0/app/auth/email/verify',
          ])
          await view.unmount()
        }
      })
    )
  })

  it('sends whoever owes none to login, unless the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), async (gone) => {
        forgetNavigation()
        kept.clear()
        let answer: () => void = () => undefined
        const asking = new Promise<void>((resolve) => (answer = resolve))
        serve(async () => {
          await asking
          return json(400, { status: 400, errors: [] })
        })
        const view = await render(<AddressCode />)
        if (gone) await view.unmount()
        answer()
        await new Promise((settle) => setTimeout(settle, 10))
        if (gone) expect(navigation.replace).not.toHaveBeenCalled()
        else {
          await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/login'))
          await view.unmount()
        }
      })
    )
  })
})

describe('a sign-in whose invited address still waits for its code', () => {
  // Each screen it can come from: what to fill in first, and what sends it.
  const SCREENS = [
    ['login', Login, 'login-submit', null],
    ['signup', Signup, 'signup-submit', null],
{%- if cookiecutter.phone != "excluded" %}
    ['the texted code', VerifyPhone, 'verify-phone-submit', 'verify-phone-code-input'],
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    ["a provider's new account", CompleteSignup, 'complete-signup-submit', null],
{%- endif %}
  ] as const

  // The backend while the code is awaited; `pendingUser` is whom a provider is signing up, if anybody.
  const waiting = (address: string, pendingUser: string | null) =>
    serve(({ method, path }) => {
      if (method === 'POST') {
        const flows = [{ id: 'verify_email', is_pending: true }]
        return json(401, { status: 401, data: { flows }, meta: { is_authenticated: false } })
      }
      if (path === '/v0/app/auth/email/verify') {
        return json(200, { status: 200, data: { email: address, invited_by: null } })
      }
      if (path === '/v0/invitation-tokens/carried/') {
        return json(200, { carried: true, email: address, invited_by: null })
      }
      if (path.endsWith('/config')) return json(200, { status: 200, data: { account: { is_open_for_signup: true } } })
      if (path === '/v0/app/auth/provider/signup' && pendingUser) {
        return json(200, { status: 200, data: { user: { email: pendingUser } } })
      }
      return json(409, { status: 409 })
    })

  it.each(SCREENS)('goes to the code screen from %s', async (_, Form, submit, field) => {
    await fc.assert(
      fc.asyncProperty(email, email, async (address, main) => {
        forgetNavigation()
        kept.clear()
        const calls = waiting(address, main)
        const view = await render(<Form />)
        await waitFor(() => expect(view.getByTestId(submit)).toBeTruthy())
        await waitFor(() => {
          const shown = view.queryByTestId('complete-signup-email') ?? view.queryByTestId('invited-as-notice')
          if (shown) expect(String(shown.props.children)).toContain(address)
        })
        if (field) await fireEvent.changeText(view.getByTestId(field), 'ABCD-EFGH')

        await fireEvent.press(view.getByTestId(submit))

        await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/address-code'))
        expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1)
        await view.unmount()
      })
    )
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('goes there when a provider signs them in again, with no account left to finish', async () => {
    await fc.assert(
      fc.asyncProperty(email, async (address) => {
        forgetNavigation()
        kept.clear()
        waiting(address, null)
        const view = await render(<CompleteSignup />)
        await waitFor(() => expect(navigation.replace.mock.calls).toEqual([['/address-code']]))
        await view.unmount()
      })
    )
  })
{%- endif %}
})
