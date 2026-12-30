import { TryEmailAgainButton } from '@/components/app-admin/TryEmailAgainButton'
{% if cookiecutter.oauth_provider != "excluded" -%}
import { AuthorizedApplicationsList } from '@/components/app-auth/AuthorizedApplicationsList'
{% endif -%}
{% if cookiecutter.social_login != "excluded" -%}
import { ConnectionsList } from '@/components/app-auth/ConnectionsList'
{% endif -%}
import { DeleteAccount } from '@/components/app-auth/DeleteAccount'
import { RefusedEmailBanner } from '@/components/app-auth/RefusedEmailBanner'
import { SecondFactorBanner } from '@/components/app-auth/SecondFactorBanner'
import { SessionsList } from '@/components/app-auth/SessionsList'

{% if cookiecutter.oauth_provider != "excluded" -%}
import { words } from '../../support/arbitraries'
{% endif -%}
import { confirming, freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor{% if cookiecutter.oauth_provider != "excluded" %}, within{% endif %} } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const config = vi.hoisted(() => ({
  DOMAIN: 'test-project.test',
{%- if cookiecutter.social_login != "excluded" %}
  SOCIAL_LOGIN: { ENABLED: true, PROVIDERS: [] as string[], ICONS: [] as string[], ADMIN_ONLY: [] as string[] },
{%- endif %}
}))
vi.mock('@/config/public', () => ({ CONFIG: config }))

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const sessions = fc
  .uniqueArray(
    fc.record({
      id: fc.integer({ min: 1, max: 9999 }),
      ip: fc.ipV4(),
      is_current: fc.constant(false),
      user_agent: fc.constantFrom('', 'curl/8', 'Mozilla/5.0 (Windows NT 10.0) Chrome/120'),
      created_at: fc.integer({ min: 1600000000, max: 1900000000 }),
    }),
    { selector: (session) => session.id, minLength: 1, maxLength: 4 }
  )
  .chain((list) =>
    fc
      .nat(list.length - 1)
      .map((current) => list.map((session, index) => ({ ...session, is_current: index === current })))
  )

const secondFactor = fc.record({
  required: fc.boolean(),
  required_from: fc.option(
    fc
      .date({ min: new Date('2026-01-01T00:00:00Z'), max: new Date('2035-12-31T00:00:00Z'), noInvalidDate: true })
      .map((date) => date.toISOString().slice(0, 10)),
    { nil: null }
  ),
  reason: fc.constantFrom('policy', 'setting', null),
  has: fc.boolean(),
})

describe('the second-factor reminder', () => {
  test.prop([fc.option(secondFactor, { nil: undefined })], {
    // Unread, and due: the draws reach each only sometimes.
    examples: [[undefined], [{ required: true, required_from: '2027-01-15', reason: 'policy', has: false }]],
  })('shows only while one is required from a day ahead, of somebody without one, naming that day', async (drawn) => {
    freshDom()
    const asked = vi.fn(async () => (drawn ? json(200, { second_factor: drawn }) : json(503, {})))
    vi.stubGlobal('fetch', asked)
    render(<SecondFactorBanner />)
    const due = drawn?.required && !drawn.has ? drawn.required_from : null
    if (due) {
      const day = new Date(due)
      // Read in UTC, so the day named is the day given, never the one before.
      const banner = await screen.findByRole('status')
      expect(banner.textContent).toContain(`${day.getUTCDate()}, ${day.getUTCFullYear()}`)
      expect(screen.getByRole('link').getAttribute('href')).toBe('/profile/two-factor')
    } else {
      await waitFor(() => expect(asked).toHaveBeenCalled())
      await new Promise((resolve) => setTimeout(resolve, 5))
      expect(screen.queryByRole('status')).toBeNull()
    }
  })
})

describe('mail that comes back', () => {
  test.prop([fc.emailAddress(), fc.boolean(), fc.boolean()], {
    examples: [
      ['a@example.test', true, true],
      ['a@example.test', true, false],
      ['a@example.test', false, true],
      ['a@example.test', false, false],
    ],
  })('is said until trying the address again was heard, by them or by staff', async (email, heard, theirs) => {
    freshDom()
    const sent = vi.fn(async () => (heard ? new Response(null, { status: 204 }) : json(500, {})))
    vi.stubGlobal('fetch', sent)
    render(theirs ? <RefusedEmailBanner email={email} /> : <TryEmailAgainButton person="u2" />)
    if (theirs) expect(screen.getByRole('status').textContent).toContain(email)
    fireEvent.click(screen.getByRole('button'))
    if (theirs && heard) await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    else await waitFor(() => expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false))
    expect(sent).toHaveBeenCalledOnce()
  })
})

describe('a person the backend turns away until they set up a second factor', () => {
  // Under one of the pages it may stay on, or anywhere else; '/auth' without its slash is elsewhere.
  const page = fc
    .tuple(fc.constantFrom('', '/profile/two-factor', '/auth', '/docs'), fc.stringMatching(/^(\/[a-z]{0,8}){1,2}$/))
    .map(([under, rest]) => `${under}${rest}`)
  test.prop([page], { examples: [['/auth/login'], ['/dashboard'], ['/docs/legal'], ['/whats-new'], ['/authx']] })(
    'is sent to set one up from any page but setting one up, signing in or out, and the public docs',
    async (at) => {
      freshDom()
      const assign = vi.fn()
      const real = window.location
      // The API client still reads where it is from.
      const { href, origin, protocol, host, hostname, port } = real
      Object.defineProperty(window, 'location', {
        value: { href, origin, protocol, host, hostname, port, pathname: at, assign },
        writable: true,
      })
      navigation.pathname = at
      const factor = { required: true, required_from: null, reason: 'policy', has: false }
      const asked = vi.fn(async () => json(200, { second_factor: factor }))
      vi.stubGlobal('fetch', asked)
      try {
        render(<SecondFactorBanner />)
        await waitFor(() => expect(asked).toHaveBeenCalled())
        const ungated = ['/profile/two-factor', '/auth/', '/docs/', '/whats-new'].some((start) => at.startsWith(start))
        if (ungated) await new Promise((resolve) => setTimeout(resolve, 5))
        else await waitFor(() => expect(assign).toHaveBeenCalled())
        expect(assign.mock.calls).toEqual(ungated ? [] : [['/profile/two-factor']])
        expect(screen.queryByRole('status')).toBeNull()
      } finally {
        Object.defineProperty(window, 'location', { value: real, writable: true })
      }
    }
  )
})

describe("this person's sessions", () => {
  test.prop([sessions])(
    'are each named by device, the current one marked, with one way out of all the others',
    (list) => {
      freshDom()
      render(<SessionsList initialSessions={list} />)
      expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(list.length)
      expect(screen.getAllByText('This device')).toHaveLength(1)
      expect(screen.queryAllByText('Unknown device')).toHaveLength(
        list.filter((session) => session.user_agent === '').length
      )
      const others = list.length - 1
      expect(screen.queryByRole('button', { name: /other device/ }) !== null).toBe(others > 0)
    }
  )

  // One property per answer: ended, refused saying why, refused saying nothing, which falls back to the list's own words.
  for (const [refused, saysWhy, label] of [
    [false, false, 'ended'],
    [true, true, 'refused, saying why'],
    [true, false, 'refused, saying nothing'],
  ] as const)
    test.prop([sessions, fc.boolean()])(
      `end the one asked for, or all the others, keeping the list the server answers: ${label}`,
      async (list, everyOther) => {
        freshDom()
        navigation.refresh.mockClear()
        const remaining = list.filter((session) => session.is_current)
        const sent = vi.fn(async () =>
          refused
            ? json(400, { status: 400, errors: saysWhy ? [{ message: 'Not now.' }] : [] })
            : json(200, { status: 200, data: remaining })
        )
        vi.stubGlobal('fetch', sent)
        render(<SessionsList initialSessions={list} />)
        const others = list.filter((session) => !session.is_current)
        if (everyOther && others.length === 0) return
        await confirming(
          everyOther
            ? screen.getByRole('button', { name: /other device/ })
            : screen.getAllByRole('button', { name: 'Sign out' })[0]
        )
        await vi.waitFor(() => expect(calls(sent).some(([input]) => (input as Request).method === 'DELETE')).toBe(true))
        const deleted = calls(sent)
          .map(([input]) => input as Request)
          .find((request) => request.method === 'DELETE') as Request
        expect((await deleted.json()).sessions).toEqual(everyOther ? others.map((session) => session.id) : [list[0].id])
        if (refused) {
          await vi.waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith(saysWhy ? 'Not now.' : 'Unable to sign out of that device.')
          )
          expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(list.length)
        } else {
          await vi.waitFor(() =>
            expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(remaining.length)
          )
          expect(navigation.refresh).toHaveBeenCalled()
        }
      }
    )
})
{%- if cookiecutter.social_login != "excluded" %}

const providerId = fc.stringMatching(/^[a-z]{3,8}$/)

describe("this person's connected accounts", () => {
  test.prop([fc.uniqueArray(providerId, { maxLength: 3 }), fc.nat()])(
    'show every configured provider, connected or offered for connecting',
    (ids, pick) => {
      freshDom()
      config.SOCIAL_LOGIN.PROVIDERS = ids
      const connected = ids
        .filter((_, index) => index % 2 === pick % 2)
        .map((id, index) => ({ id: index + 1, provider: { id, name: id }, uid: `uid-${id}`, display: { name: id } }))
      render(
        <ConnectionsList
          initialProviders={connected}
          connectAction="http://auth.test-project.test/v0/browser/auth/provider/redirect"
          callbackUrl="http://test-project.test/profile/connections"
        />
      )
      if (ids.length === 0) {
        expect(screen.getByText('No social providers are configured.')).toBeTruthy()
        return
      }
      expect(screen.queryAllByRole('button', { name: 'Disconnect' })).toHaveLength(connected.length)
      expect(screen.queryAllByRole('button', { name: 'Connect' })).toHaveLength(ids.length - connected.length)
    }
  )

  test.prop([fc.uniqueArray(providerId, { minLength: 1, maxLength: 3 }), fc.boolean(), fc.boolean()])(
    'disconnect one, keeping the list the server answers',
    async (ids, refused, saysWhy) => {
      freshDom()
      config.SOCIAL_LOGIN.PROVIDERS = ids
      const connected = ids.map((id, index) => ({
        id: index + 1,
        provider: { id, name: id },
        uid: `uid-${id}`,
        display: { name: id },
      }))
      const sent = vi.fn(async () =>
        refused
          ? json(400, { status: 400, errors: saysWhy ? [{ message: 'Last way in.' }] : [] })
          : json(200, { status: 200, data: connected.slice(1) })
      )
      vi.stubGlobal('fetch', sent)
      render(
        <ConnectionsList
          initialProviders={connected}
          connectAction="http://auth.test-project.test/x"
          callbackUrl="http://test-project.test/y"
        />
      )
      await confirming(screen.getAllByRole('button', { name: 'Disconnect' })[0])
      const deleted = () =>
        calls(sent)
          .map(([input]) => input)
          .find((input) => input instanceof Request && input.method === 'DELETE') as Request | undefined
      await vi.waitFor(() => expect(deleted()).toBeDefined())
      const body = await (deleted() as Request).json()
      expect(body).toEqual({ provider: ids[0], account: `uid-${ids[0]}` })
      if (refused)
        await vi.waitFor(() =>
          expect(toast.error).toHaveBeenCalledWith(saysWhy ? 'Last way in.' : 'Could not disconnect account.')
        )
      else
        await vi.waitFor(() =>
          expect(screen.queryAllByRole('button', { name: 'Disconnect' })).toHaveLength(ids.length - 1)
        )
    }
  )

  test.prop([fc.uniqueArray(providerId, { minLength: 1, maxLength: 3 }), fc.nat()])(
    'connect the one pressed, and go on to it once proved where that was refused',
    async (ids, pick) => {
      freshDom()
      config.SOCIAL_LOGIN.PROVIDERS = ids
      const submitted = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {})
      document.cookie = 'csrftoken=abc; path=/'
      const list = (connectError?: string) => (
        <ConnectionsList
          initialProviders={[]}
          connectAction="http://auth.test-project.test/x"
          callbackUrl="http://test-project.test/y"
          connectError={connectError}
        />
      )
      const { unmount } = render(list())
      fireEvent.click(screen.getAllByRole('button', { name: 'Connect' })[pick % ids.length])
      await vi.waitFor(() => expect(submitted).toHaveBeenCalledOnce())
      const form = submitted.mock.contexts[0] as HTMLFormElement
      expect(new FormData(form).get('provider')).toBe(ids[pick % ids.length])
      unmount()

      render(list('reauthentication_required'))
      expect(decodeURIComponent(navigation.replace.mock.calls[0][0])).toContain('?resume=')
      form.remove()
      submitted.mockRestore()
      sessionStorage.clear()
      document.cookie = 'csrftoken=; path=/; max-age=0'
    }
  )

  // Every reason in each example: drawn one at a time among six, some run would miss one.
  const REASONS = [
    undefined,
    'reauthentication_required',
    'cancelled',
    'connected_other',
    'permission_denied',
    'unknown',
  ]
  test.prop([fc.stringMatching(/^(\/[a-z]{1,6}){1,2}$/)])(
    'say why a connection failed, and drop the reason from the address, proving first where that was the reason',
    (pathname) => {
      for (const reason of REASONS) {
        freshDom()
        config.SOCIAL_LOGIN.PROVIDERS = ['github']
        navigation.replace.mockClear()
        navigation.pathname = pathname
        render(
          <ConnectionsList
            initialProviders={[]}
            connectAction="http://auth.test-project.test/x"
            callbackUrl="http://test-project.test/y"
            connectError={reason}
          />
        )
        const said: Record<string, string> = {
          cancelled: 'Connection canceled.',
          connected_other: 'That account is already connected to a different user.',
          permission_denied: 'Log in to connect an account.',
          unknown: 'Could not connect that account. Try again.',
        }
        if (reason && said[reason]) expect(screen.getByText(said[reason])).toBeTruthy()
        if (!reason) expect(navigation.replace).not.toHaveBeenCalled()
        else
          expect(navigation.replace).toHaveBeenCalledWith(
            reason === 'reauthentication_required' ? `/auth/prove?next=${encodeURIComponent(pathname)}` : pathname
          )
      }
    }
  )
})
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}

const applications = fc
  .uniqueArray(
    fc.record({
      id: fc.integer({ min: 1, max: 9999 }),
      name: words,
      scopes: fc.subarray(['openid', 'profile', 'email', 'users:view:user']),
      granted_at: fc
        .date({ min: new Date('2020-01-01'), max: new Date('2030-01-01'), noInvalidDate: true })
        .map((date) => date.toISOString()),
    }),
    { selector: (application) => application.id, maxLength: 3 }
  )
  .filter((list) => new Set(list.map((application) => application.name)).size === list.length)

describe('the apps this person let in', () => {
  test('say so when there are none', () => {
    freshDom()
    const described = {}
    render(<AuthorizedApplicationsList initialApplications={[]} described={described} />)
    expect(screen.getByText('No app can see your account.')).toBeTruthy()
  })

  // One property per answer: a refusal that says nothing is one draw in four beside a list that may be empty.
  for (const [refused, saysWhy, label] of [
    [false, false, 'taken'],
    [true, true, 'refused, saying why'],
    [true, false, 'refused, saying nothing'],
  ] as const)
    test.prop([applications.filter((list) => list.length > 0), fc.nat()])(
      `lose their access only once the server took it, and a retry is the same request: ${label}`,
      async (list, pick) => {
        freshDom()
        const sent = vi.fn(async () =>
          refused ? json(400, saysWhy ? { detail: 'Not yet.' } : {}) : new Response(null, { status: 204 })
        )
        vi.stubGlobal('fetch', sent)
        const described = { 'users:view:user': 'See people' }
        render(<AuthorizedApplicationsList initialApplications={list} described={described} />)
        const target = list[pick % list.length]
        const row = () => screen.getByText(target.name).closest('li') as HTMLElement
        if (target.scopes.includes('users:view:user')) expect(row().textContent).toContain('See people')
        await confirming(within(row()).getByRole('button', { name: 'Remove access' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(1))
        if (!refused) {
          await vi.waitFor(() => expect(screen.queryByText(target.name)).toBeNull())
          return
        }
        await vi.waitFor(() =>
          expect(toast.error).toHaveBeenCalledWith(saysWhy ? 'Not yet.' : 'Could not remove its access.')
        )
        await confirming(within(row()).getByRole('button', { name: 'Remove access' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(2))
        const keys = calls(sent).map(([input]) => (input as Request).headers.get('Idempotency-Key'))
        expect(keys[1]).toBe(keys[0])
      }
    )
})
{%- endif %}

const deletion = fc.record({
  deletion_mode: fc.constantFrom('erase' as const, 'anonymize' as const),
  after_days: fc.integer({ min: 1, max: 60 }),
  self_deletion: fc.constant(true),
  store_subscription_renews: fc.boolean(),
})
const deletesAt = fc
  .date({ min: new Date('2026-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString())

// What asking can come back as: scheduled, sent off to prove it is them first, or failed otherwise.
function answer(outcome: 'scheduled' | 'prove first' | 'failed', at: string) {
  if (outcome === 'scheduled') return json(202, { deletes_at: at })
  if (outcome === 'prove first')
    return new Response('{}', { status: 403, headers: { 'X-Reauthentication-Required': '1' } })
  return json(500, {})
}

describe('deleting this account', () => {
  // One property per answer: scheduled, sent off to prove it is them first, or failed otherwise.
  for (const outcome of ['scheduled', 'prove first', 'failed'] as const)
    test.prop([deletion, deletesAt, fc.boolean()])(
      `says what it does, asks only once confirmed, and leaves only once scheduled: ${outcome}`,
      async (described, at, backOut) => {
        freshDom()
        const location = { href: '', origin: 'http://test-project.test', pathname: '/profile/details', search: '' }
        vi.stubGlobal('location', location)
        const sent = vi.fn(async () => answer(outcome, at))
        vi.stubGlobal('fetch', sent)
        render(<DeleteAccount deletion={described} />)
        expect(screen.queryByText(/nameless/) !== null).toBe(described.deletion_mode === 'anonymize')
        expect(screen.queryByText(/^Your subscription keeps renewing/) !== null).toBe(
          described.store_subscription_renews
        )
        expect(
          screen.getByText(
            described.after_days === 1 ? /^It happens a day/ : new RegExp(`^It happens ${described.after_days} days`)
          )
        ).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
        if (backOut) {
          fireEvent.click(screen.getByRole('button', { name: 'Keep my account' }))
          expect(screen.getByRole('button', { name: 'Delete my account' })).toBeTruthy()
          expect(sent).not.toHaveBeenCalled()
          vi.unstubAllGlobals()
          return
        }
        fireEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }))

        await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce())
        const [request] = calls(sent)[0] as [Request]
        expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/users/me/deletion/'])
        if (outcome === 'scheduled') {
          await vi.waitFor(() =>
            expect(location.href).toBe(`${location.origin}/auth/deletion-scheduled?on=${encodeURIComponent(at)}`)
          )
          expect(toast.error).not.toHaveBeenCalled()
        } else if (outcome === 'prove first') {
          // The page leaves for the proof, carrying the ask back with it, so nothing is said here.
          await vi.waitFor(() => expect(location.href).toMatch(/^\/auth\/prove\?next=%2Fprofile%2Fdetails%3Fresume%3D/))
          expect(toast.error).not.toHaveBeenCalled()
        } else {
          await vi.waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith('Your account could not be scheduled for deletion. Try again.')
          )
          expect(location.href).toBe('')
          expect(screen.getByRole('button', { name: 'Yes, delete my account' })).toHaveProperty('disabled', false)
        }
        vi.unstubAllGlobals()
      }
    )
})
