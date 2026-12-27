import { AskAgesForm } from '@/components/app-admin/AskAgesForm'
import { AgeBanner } from '@/components/app-auth/AgeBanner'
import { AgeQuestion } from '@/components/app-auth/AgeQuestion'
{% if cookiecutter.social_login != "excluded" -%}
import { CompleteSignupForm } from '@/components/app-auth/CompleteSignupForm'
{% endif -%}
import { SignupForm } from '@/components/app-auth/SignupForm'

import SiteSettingsPage from '@/app/admin/settings/page'
import AgePage from '@/app/auth/age/page'
import TooYoungPage from '@/app/auth/too-young/page'
import StoragePage from '@/app/docs/storage/page'
import RootLayout from '@/app/layout'
import { NOTE_LASTS_MS, birthDateOf, datePartOrder, mayStayUnasked, spelledOut, wasTurnedAway } from '@/lib/age'
import { createApi } from '@/lib/apiClients'

import { world } from '../../support/backend'
import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const day = fc.date({
  min: new Date('1900-01-01T00:00:00Z'),
  max: new Date('2030-12-31T00:00:00Z'),
  noInvalidDate: true,
})
const iso = day.map((date) => date.toISOString().slice(0, 10))
const json = (status: number, body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

/** Every path beside its answer, the session's and the config's drawn; what was posted is kept. */
function serving(answers: Record<string, () => Response>, user: object | null = null, minimumAge = 0) {
  const posted: { path: string; body: unknown }[] = []
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    // Its signal is jsdom's, which a Request made here refuses.
    const request = input instanceof Request ? input : new Request(input, { ...init, signal: undefined })
    const { pathname } = new URL(request.url)
    if (request.method === 'POST') posted.push({ path: pathname, body: JSON.parse((await request.text()) || 'null') })
    if (answers[pathname]) return answers[pathname]()
    if (pathname.endsWith('/config'))
      return json(200, {
        data: { account: { is_open_for_signup: true, password_min_length: 8, minimum_age: minimumAge } },
      })
    if (pathname.endsWith('/auth/session'))
      return user
        ? json(200, { data: { user }, meta: { is_authenticated: true } })
        : json(401, { data: { flows: [] }, meta: { is_authenticated: false } })
    return json(200, pathname.endsWith('/languages/') ? { offered: ['en'], default: 'en' } : [])
  })
  vi.stubGlobal('fetch', fetcher)
  requestHeaders.value = new Headers({ host: 'test-project.test', cookie: 'sessionid=abc' })
  requestCookies.value = { sessionid: 'abc' }
  return posted
}

async function show(page: Promise<unknown> | unknown) {
  freshDom()
  render(<>{(await resolveServerTree((await page) as React.ReactNode)) as React.ReactNode}</>)
}

function leaving(pathname: string) {
  const assign = vi.fn()
  const { href, origin, protocol, host, hostname, port } = window.location
  vi.stubGlobal('location', { href, origin, protocol, host, hostname, port, pathname, assign })
  return assign
}

function enter([year, month, date]: string[]) {
  fireEvent.change(screen.getByLabelText('Year'), { target: { value: year } })
  fireEvent.change(screen.getByLabelText('Month'), { target: { value: String(Number(month)) } })
  fireEvent.change(screen.getByLabelText('Day'), { target: { value: String(Number(date)) } })
}

describe('a birth date as typed', () => {
  test.prop([iso])(
    'is written back the same, spelled out as that very day, and none while a part is missing',
    (date) => {
      const [year, month, at] = date.split('-')
      const parts = { year, month: String(Number(month)), day: String(Number(at)) }
      expect(birthDateOf(parts)).toBe(date)
      for (const part of ['year', 'month', 'day']) expect(birthDateOf({ ...parts, [part]: '' })).toBe('')
      expect(spelledOut(date, 'en')).toContain(`${Number(at)}, ${Number(year)}`)
    }
  )

  test.prop([fc.constantFrom('2001-02-30', '2001-13-01', '1-01-01', '99-9-9')])(
    'is shown as it is when no such day exists',
    (typed) => {
      expect(spelledOut(typed, 'en')).toBe(typed)
    }
  )

  test.prop([fc.constantFrom('en', 'de', 'ja', 'tr', 'hu')])(
    'has each of its parts once, in any language',
    (language) => {
      expect([...datePartOrder(language)].sort()).toEqual(['day', 'month', 'year'])
    }
  )
})

describe('the note that somebody was turned away', () => {
  test.prop([fc.integer({ min: 0, max: 3 * NOTE_LASTS_MS })], { examples: [[NOTE_LASTS_MS - 1], [NOTE_LASTS_MS]] })(
    'stands for a day, and is gone from the browser after it',
    (since) => {
      const now = 1_800_000_000_000
      vi.spyOn(Date, 'now').mockReturnValue(now)
      window.localStorage.setItem('too-young', String(now - since))
      expect(wasTurnedAway()).toBe(since < NOTE_LASTS_MS)
      expect(window.localStorage.getItem('too-young') !== null).toBe(since < NOTE_LASTS_MS)
      vi.restoreAllMocks()
      window.localStorage.clear()
    }
  )

  test('is nothing in a browser that stores nothing', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    expect(wasTurnedAway()).toBe(false)
    vi.unstubAllGlobals()
  })
})

{% if cookiecutter.social_login != "excluded" -%}
describe('finishing a signup that began at a provider', () => {
  test.prop([fc.constantFrom(null, 13)], { examples: [[null], [13]] })(
    'asks for the birth date too, while one is asked: %s',
    async (age) => {
      freshDom()
      window.localStorage.clear()
      const refusal = { code: 'not_a_birth_date', param: 'birth_date', message: 'No.' }
      const posted = serving({
        '/v0/browser/auth/provider/signup': () => json(400, { errors: age ? [refusal] : [] }),
      })
      render(<CompleteSignupForm email="a@example.test" suggestedUsername="jane" minimumAge={age} />)
      expect(screen.queryByRole('group') !== null).toBe(age !== null)
      for (const input of document.querySelectorAll<HTMLInputElement>('input[name]'))
        fireEvent.change(input, { target: { value: input.name === 'phone' ? '+14155550123' : 'long enough' } })
      if (age) enter(['1985', '03', '12'])
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
      await waitFor(() => expect(posted).toHaveLength(1))
      expect((posted[0].body as { birth_date?: string }).birth_date).toBe(age ? '1985-03-12' : undefined)
      if (age) expect(await screen.findByText('No.')).toBeTruthy()
    }
  )
})

{% endif -%}
describe('signing up while an age is asked', () => {
  const SIGNUP = '/v0/browser/auth/signup'
  const fill = () => {
    for (const input of document.querySelectorAll<HTMLInputElement>('input[name]'))
      fireEvent.change(input, {
        target: {
          value: { email: 'a@example.test', phone: '+14155550123', password: 'long enough' }[input.name] ?? 'jane',
        },
      })
  }
  const send = () => fireEvent.submit(document.querySelector('form') as HTMLFormElement)

  test.prop([iso, fc.boolean()], {
    examples: [
      ['2015-03-02', true],
      ['1990-03-02', false],
    ],
  })('sends the date with the time zone, once there is one, and ends when it is too young', async (date, tooYoung) => {
    freshDom()
    window.localStorage.clear()
    const refusal = { code: tooYoung ? 'too_young' : 'not_a_birth_date', param: 'birth_date', message: 'No.' }
    const posted = serving({ [SIGNUP]: () => json(400, { errors: [refusal] }) })
    render(<SignupForm minimumAge={13} />)
    fill()
    send()
    expect((await screen.findByRole('alert')).textContent).toBe('Enter your date of birth.')
    expect(posted).toEqual([])

    enter(date.split('-'))
    send()

    if (tooYoung) await waitFor(() => expect(navigation.replace.mock.calls).toEqual([['/auth/too-young']]))
    else await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No.'))
    expect(posted[0].body).toMatchObject({ birth_date: date, time_zone: expect.any(String) })
    expect(wasTurnedAway()).toBe(tooYoung)

    // Another try in the same browser goes no further.
    freshDom()
    render(<SignupForm minimumAge={13} />)
    expect(navigation.replace.mock.calls).toEqual(tooYoung ? [['/auth/too-young']] : [])
    window.localStorage.clear()
  })

  test.prop([fc.constantFrom('birth_date', 'email')], { examples: [['birth_date'], ['email']] })(
    'asks nothing until the server wants a birth date: %s',
    async (param) => {
      freshDom()
      const posted = serving({ [SIGNUP]: () => json(400, { errors: [{ code: 'required', param, message: 'No.' }] }) })
      render(<SignupForm />)
      expect(screen.queryByRole('group')).toBeNull()
      fill()
      send()
      await waitFor(() => expect(screen.getByText('No.')).toBeTruthy())
      expect(screen.queryByRole('group') !== null).toBe(param === 'birth_date')
      expect(posted[0].body).not.toHaveProperty('birth_date')
    }
  )
})

describe('the question an account waits with', () => {
  const ANSWER = '/v0/users/me/age/'
  const OUTCOMES = ['kept', 'deleted', 'no date', 'no words', 'down'] as const
  type Outcome = (typeof OUTCOMES)[number]

  test.prop([iso, fc.constantFrom(...OUTCOMES)], {
    examples: OUTCOMES.map((outcome): [string, Outcome] => ['1985-03-12', outcome]),
  })('is sent only once confirmed, and ends as the server says', async (date, outcome) => {
    freshDom()
    window.localStorage.clear()
    const assign = leaving('/auth/age')
    const answers: Record<Outcome, () => Response> = {
      kept: () => json(200, { account_kept: true }),
      deleted: () => json(200, { account_kept: false }),
      'no date': () => json(400, { birth_date: ['Not one.'] }),
      'no words': () => json(400, { time_zone: ['Odd.'] }),
      down: () => json(503, {}),
    }
    const posted = serving({ [ANSWER]: answers[outcome] })
    render(<AgeQuestion />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter your date of birth.')
    enter(date.split('-'))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('status').textContent).toContain(spelledOut(date, 'en'))
    fireEvent.click(screen.getByRole('button', { name: 'No, change it' }))
    enter(date.split('-'))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(posted).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: "Yes, that's right" }))

    const leads = { kept: '/', deleted: '/auth/too-young' }[outcome as string]
    const says = { 'no date': 'Not one.', 'no words': "We couldn't check that. Try again." }[outcome as string]
    if (leads) await waitFor(() => expect(assign.mock.calls).toEqual([[leads]]))
    else if (says) await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(says))
    else await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't check that. Try again."))
    expect(posted).toEqual([{ path: ANSWER, body: { birth_date: date, time_zone: expect.any(String) } }])
    expect(wasTurnedAway()).toBe(outcome === 'deleted')
    window.localStorage.clear()
    vi.unstubAllGlobals()
  })

  test.prop([fc.constantFrom('now', '2027-01-15', undefined)])(
    'has a page only while it is owed: %s',
    async (age_due) => {
      serving({}, { id: '1', email: 'a@example.test', display: 'a', age_due })
      const opened = show(AgePage())
      if (!age_due) {
        await expect(opened).rejects.toThrow('NEXT_REDIRECT:/')
        return
      }
      await opened
      expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    }
  )

  test('ends on a page with no way on', async () => {
    serving({})
    await show(TooYoungPage())
    expect(screen.getByText("You can't have an account yet")).toBeTruthy()
    expect([...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]).toEqual([])
  })
})

describe('somebody who owes a birth date', () => {
  test.prop(
    [fc.constantFrom('now', '2027-01-15'), fc.constantFrom('/', '/profile', '/auth/age', '/docs/x', '/whats-new')],
    {
      examples: [
        ['now', '/'],
        ['now', '/auth/age'],
        ['2027-01-15', '/'],
        ['2027-01-15', '/auth/age'],
      ],
    }
  )('is told before the day, and from it on sent to the question', (due, at) => {
    freshDom()
    const assign = leaving(at)
    navigation.pathname = at
    render(<AgeBanner due={due} />)
    expect(assign.mock.calls).toEqual(due === 'now' && !mayStayUnasked(at) ? [['/auth/age']] : [])
    expect(screen.queryByRole('status') !== null).toBe(due !== 'now' && at !== '/auth/age')
    navigation.pathname = '/'
    vi.unstubAllGlobals()
  })

  test.prop([fc.constantFrom('/', '/auth/age')])(
    'is sent there by any refusal too, unless there already: %s',
    async (at) => {
      leaving(at)
      serving({ '/v0/users/me/': () => json(403, {}, { 'X-Age-Required': '1' }) })
      const settled = vi.fn()
      void createApi('http://api.test-project.test').me().then(settled)
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(settled).toHaveBeenCalledTimes(at === '/auth/age' ? 1 : 0)
      if (at === '/') expect(window.location.href).toBe('/auth/age')
      vi.unstubAllGlobals()
    }
  )

  test.prop([fc.constantFrom('2027-01-15', undefined)])(
    'meets it on every page, before any second factor: %s',
    async (age_due) => {
      serving({}, { id: '1', email: 'a@example.test', display: 'a', age_due })
      await show(RootLayout({ children: <p>content</p> }))
      expect(screen.queryByText(/you'll need to give your date of birth/) !== null).toBe(Boolean(age_due))
    }
  )

  test.prop([fc.boolean()], { examples: [[true], [false]] })(
    'stands beside the note that mail comes back, where it does: %s',
    async (email_refused) => {
      serving({}, { id: '1', email: 'a@example.test', display: 'a', email_refused })
      await show(RootLayout({ children: <p>content</p> }))
      expect(screen.queryByText(/^Mail to a@example.test comes back/) !== null).toBe(email_refused)
    }
  )
})

describe('what is told of all this', () => {
  test.prop([fc.constantFrom(0, 13)])(
    'names the note on the cookies page only while an age is asked: %s',
    async (age) => {
      serving({}, null, age)
      await show(StoragePage())
      expect(screen.queryByRole('rowheader', { name: 'too-young' }) !== null).toBe(age > 0)
    }
  )
})

describe('staff asking whoever has an account already', () => {
  const ASKING = '/v0/age-asking/'

  test.prop([fc.nat(5), fc.option(iso, { nil: null }), fc.boolean(), fc.boolean()], {
    examples: [
      [2, '2027-02-01', true, true],
      [2, '2027-02-01', true, false],
      [2, null, true, true],
      [1, '2027-02-01', false, true],
      [0, null, true, true],
    ],
  })('sees how many there are, and picks or takes back the day', async (people, asked, mayChange, works) => {
    freshDom()
    const posted = serving({ [ASKING]: () => json(works ? 200 : 503, {}) })
    const asking = { minimum_age: 13, people, day: asked }
    render(<AskAgesForm asking={asking} mayChange={mayChange} />)
    const buttons = screen.queryAllByRole('button').map(({ textContent }) => textContent)
    expect(buttons).toEqual(people && mayChange ? ['Ask them', ...(asked ? ['Stop asking'] : [])] : [])
    if (!buttons.length) return

    if (asked) fireEvent.click(screen.getByRole('button', { name: 'Stop asking' }))
    else {
      fireEvent.change(screen.getByLabelText('Ask them from'), { target: { value: '2027-03-01' } })
      fireEvent.click(screen.getByRole('button', { name: 'Ask them' }))
    }
    await waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
    expect(posted).toEqual([{ path: ASKING, body: { day: asked ? null : '2027-03-01' } }])
    expect(navigation.refresh).toHaveBeenCalledTimes(works ? 1 : 0)
  })

  test.prop([fc.constantFrom(0, 13), world])(
    'finds it among the site settings only while one is set',
    async (age, w) => {
      const me = { id: '1', is_staff: true, is_superuser: true, permissions: [] }
      serving(
        {
          '/v0/users/me/': () => json(200, me),
          '/v0/site-settings/': () => json(200, w.siteSettings, { ETag: '"1"' }),
          [ASKING]: () => json(200, { minimum_age: age, people: 0, day: null }),
        },
        me
      )
      await show(SiteSettingsPage())
      expect(screen.queryByRole('region', { name: 'People who already have an account' }) !== null).toBe(age > 0)
    }
  )
})
