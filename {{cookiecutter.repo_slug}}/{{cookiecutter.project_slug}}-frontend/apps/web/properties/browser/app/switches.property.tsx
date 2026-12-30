{%- set pages = cookiecutter.social_login != "excluded" or cookiecutter.personal_access_tokens != "excluded" or cookiecutter.phone != "excluded" -%}
{%- set banner = cookiecutter.impersonation != "excluded" -%}
{%- set legal = cookiecutter.legal_documents != "excluded" -%}
{%- set documents = cookiecutter.legal_documents != "excluded" -%}
{%- set switching = documents or cookiecutter.social_login != "excluded" or cookiecutter.personal_access_tokens != "excluded" -%}
{%- set switches = switching or cookiecutter.phone != "excluded" -%}
{% if legal -%}
import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
{% endif -%}
import { ProfileHeading } from '@/components/app-auth/ProfileHeading'
import { SiteFooter } from '@/components/app-legal/SiteFooter'
import { SettingsRow } from '@/components/app/SettingsPanel'

{% if documents -%}
import { LEGAL_DOCUMENTS } from '@/__tests__/support/legalDocumentList'
{% endif -%}
{% if cookiecutter.phone != "excluded" -%}
import { phoneRequirement } from '@/config/phone'
{% endif -%}
{% if switches -%}
import { CONFIG } from '@/config/public'
{% endif -%}
{% if documents -%}
import { legalDocumentsAreOn } from '@/lib/legalDocuments'
{% endif -%}
import { PENDING_ACT_LIFETIME_MS, proveHere, takePendingAct, useResumableAct } from '@/lib/pendingAct'

{% if pages or banner -%}
import { {% if pages %}type Answers, {% endif %}{% if banner or cookiecutter.personal_access_tokens != "excluded" %}FULL_WORLD, {% endif %}{% if pages %}type World, {% endif %}backend, {% if cookiecutter.personal_access_tokens != "excluded" %}placeOf, {% endif %}world } from '../../support/backend'
{% endif -%}
import { freshDom } from '../../support/dom'
import { navigation{% if banner %}, requestCookies{% endif %}{% if pages or banner or legal %}, requestHeaders{% endif %}{% if banner %}, toast{% endif %} } from '../../support/requests'
{%- if pages or banner or legal %}
import { resolveServerTree } from '../../support/serverTree'
{%- endif %}
import { test } from '@fast-check/vitest'
import { act, {% if pages or banner or legal %}cleanup, {% endif %}{% if banner or legal %}fireEvent, {% endif %}render, renderHook, screen{% if banner %}, waitFor{% endif %} } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// The switches this project's settings turn on and off, overridden per example; anything not overridden reads as
// the environment has it.
const overrides = vi.hoisted(() => ({}) as Record<string, unknown>)
vi.mock('@/config/public', async (actual) => {
  const real = await actual<typeof import('@/config/public')>()
  const CONFIG = new Proxy(real.CONFIG, {
    get: (target, key: string) => (key in overrides ? overrides[key] : target[key as keyof typeof target]),
  })
  return { ...real, CONFIG }
})
{%- if switching %}
const switched = (key: keyof typeof CONFIG, enabled: boolean) => {
  overrides[key] = { ...(CONFIG[key] as object), ENABLED: enabled }
}
{%- endif %}

{%- if pages %}

// What a page renders, past its gates, or that it is not found.
async function open(page: (props: never) => unknown, props: object, fetcher: typeof fetch, cookie = true) {
  freshDom()
  requestHeaders.value = new Headers({ host: 'test-project.test', ...(cookie ? { cookie: 'sessionid=abc' } : {}) })
  vi.stubGlobal('fetch', fetcher)
  try {
    render(<>{(await resolveServerTree((await page(props as never)) as React.ReactNode)) as React.ReactNode}</>)
    return 'shown'
  } catch (error) {
    if ((error as Error).message === 'NEXT_NOT_FOUND') return 'not found'
    throw error
  }
}

const staff = (w: World) => backend(w, 'superuser', 'everything') as unknown as typeof fetch
{%- endif %}
{%- if banner %}

// Where an act sends the tab, read rather than followed: the test document would try to load the address.
async function withoutLeaving<T>(run: (location: { href: string }) => Promise<T>): Promise<T> {
  const real = window.location
  const location = { href: '', origin: real.origin }
  Object.defineProperty(window, 'location', { value: location, writable: true, configurable: true })
  try {
    return await run(location)
  } finally {
    Object.defineProperty(window, 'location', { value: real, writable: true, configurable: true })
  }
}
{%- endif %}

{%- if switches %}

describe('the switches', () => {
{%- if documents %}
  test.prop([fc.boolean()])('offer the legal documents only while they are on', (on) => {
    switched('LEGAL_DOCUMENTS', on)
    expect(legalDocumentsAreOn()).toBe(on)
    delete overrides.LEGAL_DOCUMENTS
  })
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}{% if documents %}
{% endif %}
  test.prop([fc.boolean()])('ask for a number only while numbers are on', (on) => {
    overrides.ACCOUNTS = { ...(CONFIG.ACCOUNTS as object), PHONE: { ENABLED: on } }
    expect(phoneRequirement()).toBe(on ? '{{ cookiecutter.phone }}' : 'none')
    delete overrides.ACCOUNTS
  })

  test.prop([world, fc.uniqueArray(fc.boolean())], {
    examples: [
      [fc.sample(world, 1)[0], []],
      [fc.sample(world, 1)[0], [false]],
      [fc.sample(world, 1)[0], [true, false]],
    ],
  })('show the number held, and the one waiting for its code', async (w, held) => {
    const { default: PhonePage } = await import('@/app/profile/(tabs)/phone/page')
    const numberOf = (pending: boolean) => (pending ? '+14155550101' : '+14155550100')
    const data = held.map((pending) => ({ phone: numberOf(pending), verified: !pending, pending }))
    const served = (async (input: RequestInfo | URL, init?: RequestInit) =>
      (input instanceof Request ? input.url : String(input)).endsWith('/account/phone')
        ? Response.json({ status: 200, data })
        : staff({ ...w, down: [] })(input, init)) as typeof fetch
    expect(await open(PhonePage, {}, served)).toBe('shown')
    for (const pending of [true, false])
      expect(screen.queryByText(numberOf(pending)) !== null).toBe(held.includes(pending))
    cleanup()
  })

  test.prop([world], { numRuns: 20 })('show staff numbers only while numbers are on', async (w) => {
    const { default: PeoplePage } = await import('@/app/admin/people/page')
    const { default: PersonPage } = await import('@/app/admin/people/[id]/page')
    // Somebody who chose a language, and somebody who follows their browser's.
    for (const [on, language] of [
      [true, 'en'],
      [false, ''],
    ] as const) {
      overrides.ACCOUNTS = { ...(CONFIG.ACCOUNTS as object), PHONE: { ENABLED: on } }
      const person = { ...(w.people[0] ?? w.me), language }
      const served = staff({ ...w, me: { ...w.me, language: 'en' }, people: [person], down: [] } as World)
      expect(await open(PeoplePage, { searchParams: Promise.resolve({}) }, served)).toBe('shown')
      expect(screen.queryAllByRole('columnheader', { name: 'Phone number' })).toHaveLength(on ? 1 : 0)
      cleanup()
      expect(await open(PersonPage, { params: Promise.resolve({ id: person.id }) }, served)).toBe('shown')
      expect(screen.queryAllByText('Phone number')).toHaveLength(on ? 1 : 0)
      expect(screen.getByText('Language').nextElementSibling?.textContent).toBe(on ? 'English' : "Their browser's")
      cleanup()
    }
    delete overrides.ACCOUNTS
  })
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}{% if documents or cookiecutter.phone != "excluded" %}
{% endif %}
  test.prop([
    world,
    fc.option(fc.oneof(fc.constantFrom('cancelled', 'denied'), fc.array(fc.constantFrom('cancelled', 'denied'))), {
      nil: undefined,
    }),
    fc.boolean(),
    // Nothing at all: the providers list fails too, and the page still opens with none linked.
    fc.constantFrom<Answers>('everything', 'no collections', 'nothing at all'),
  ])(
    'show the linked accounts while social login is on with a provider to link, whatever came back',
    async (w, error, cookie, answering) => {
      overrides.SOCIAL_LOGIN = { ...(CONFIG.SOCIAL_LOGIN as object), ENABLED: true, PROVIDERS: ['github'] }
      const { default: ConnectionsPage } = await import('@/app/profile/(tabs)/connections/page')
      const served = backend(w, 'superuser', answering) as unknown as typeof fetch
      expect(await open(ConnectionsPage, { searchParams: Promise.resolve({ error }) }, served, cookie)).toBe('shown')
      cleanup()
      // With none configured there is nothing to link, so no page.
      overrides.SOCIAL_LOGIN = { ...(CONFIG.SOCIAL_LOGIN as object), ENABLED: true, PROVIDERS: [] }
      expect(await open(ConnectionsPage, { searchParams: Promise.resolve({}) }, staff(w))).toBe('not found')
      cleanup()
      delete overrides.SOCIAL_LOGIN
    }
  )

  test.prop([world])('hide the linked accounts while social login is off', async (w) => {
    switched('SOCIAL_LOGIN', false)
    // Off, no provider is offered at all, whatever is configured.
    const { socialProviders } = await import('@/lib/socialProviders')
    expect(socialProviders()).toEqual([])
    const { default: ConnectionsPage } = await import('@/app/profile/(tabs)/connections/page')
    expect(await open(ConnectionsPage, { searchParams: Promise.resolve({}) }, staff(w))).toBe('not found')
    cleanup()
    delete overrides.SOCIAL_LOGIN
  })
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
{%- if documents or cookiecutter.phone != "excluded" or cookiecutter.social_login != "excluded" %}
{% endif %}
  test.prop([world])('hide the tokens while they are off', async (w) => {
    switched('PERSONAL_ACCESS_TOKENS', false)
    const { default: TokensPage } = await import('@/app/profile/(tabs)/tokens/page')
    expect(await open(TokensPage, {}, staff(w))).toBe('not found')
    cleanup()
    delete overrides.PERSONAL_ACCESS_TOKENS
    // On, whether or not the settings say how long one may last.
    const longest = [{ ...FULL_WORLD.settings[0], name: 'token_lifetime_days', type: 'int', value: 30 }]
    for (const [settings, down] of [
      [longest, []],
      [[], []],
      [[], [placeOf('/v0/settings/')]],
    ]) {
      expect(await open(TokensPage, {}, staff({ ...w, settings, down } as unknown as World))).toBe('shown')
      cleanup()
    }
  })
{%- endif %}
})
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}

describe('signing in as somebody', () => {
  test.prop(
    [world, fc.boolean(), fc.boolean(), fc.boolean()],
    // Signed in as somebody, hinted, and Stop both going through and failing: pinned, so each is tried every run.
    {
      examples: [
        [FULL_WORLD, true, true, true],
        [FULL_WORLD, true, true, false],
      ],
    }
  )(
    'puts the banner on every page while support is signed in as somebody, and stops from it',
    async (w, hinted, impersonated, stops) => {
      freshDom()
      w.down = []
      if (!impersonated) w.me = { ...w.me, impersonated_by: null }
      else w.me = { ...w.me, impersonated_by: w.me.impersonated_by ?? { id: w.me.id, label: 'Sam' } }
      requestHeaders.value = new Headers({ host: 'test-project.test', cookie: 'sessionid=abc' })
      requestCookies.value = { sessionid: 'abc', ...(hinted ? { impersonating: '1' } : {}) }
      vi.stubGlobal('fetch', backend(w, 'member', 'everything') as unknown as typeof fetch)
      const { default: RootLayout } = await import('@/app/layout')
      render(<>{(await resolveServerTree(await RootLayout({ children: <p>page</p> }))) as React.ReactNode}</>)
      const stop = screen.queryByRole('button', { name: 'Stop' })
      expect(stop !== null).toBe(hinted && impersonated)
      if (!stop) {
        cleanup()
        return
      }
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => (stops ? Response.json({ user: w.me.id }) : Response.json({ detail: 'no' }, { status: 400 })))
      )
      // Back to the staff member's own account on the admin, or said why not.
      const landed = await withoutLeaving(async (location) => {
        fireEvent.click(stop)
        await waitFor(() => expect(stops ? location.href : toast.error).toBeTruthy())
        if (!stops) await waitFor(() => expect(toast.error).toHaveBeenCalled())
        return location.href
      })
      expect(landed.includes(`/people/${w.me.id}`)).toBe(stops)
      cleanup()
    }
  )
})
{%- endif %}
{%- if legal %}

// `published`: the labels the API has a version of, numbered and semantic alike.
const legal = vi.hoisted(() => ({ inForce: '1' as string | null, markdown: '', published: ['1', '2', '3', '1.0.0'] }))
vi.mock('@/lib/serverApi', async (actual) => {
  const real = await actual<typeof import('@/lib/serverApi')>()
  const read = (key: string, label: string, language = 'en') => ({
    data: {
      key,
      label,
      requires_reacceptance: true,
      effective_at: null,
      published_at: '2026-01-01T00:00:00Z',
      language,
      markdown: legal.markdown,
    },
  })
  return {
    serverApi: async () => {
      const api = await real.serverApi()
      api.currentDocument = (async (key: string, language?: string) =>
        legal.inForce === null ? { data: undefined } : read(key, legal.inForce, language)) as never
      api.publishedDocumentVersion = (async (key: string, label: string, language?: string) =>
        legal.published.includes(label) ? read(key, label, language) : { data: undefined }) as never
      return api
    },
  }
})

// The version a test address names, as the page reads it: null for the one in force, undefined for none at all.
function labelled(version: string): string | null | undefined {
  if (version === 'latest') return null
  return version.startsWith('v') && version.length > 1 ? version.slice(1) : undefined
}

describe('a legal document at a version', () => {
  test.prop([fc.constantFrom('latest', 'v1')])('is not found at all while legal documents are off', async (version) => {
    switched('LEGAL_DOCUMENTS', false)
    freshDom()
    requestHeaders.value = new Headers({ host: 'test-project.test' })
    const { default: DocumentVersionPage } = await import('@/app/docs/legal/[doc]/[version]/page')
    await expect(
      DocumentVersionPage({ params: Promise.resolve({ doc: LEGAL_DOCUMENTS[0].key, version }) })
    ).rejects.toThrow('NEXT_NOT_FOUND')
    delete overrides.LEGAL_DOCUMENTS
  })

  test.prop(
    [
      fc.constantFrom('latest', 'v1', 'v2', 'v4', 'v0', 'v1.0.0', 'v', '2', 'current'),
      fc.option(fc.constantFrom('1', '2'), { nil: null }),
      fc.array(
        fc.record({ level: fc.constantFrom('##', '###'), text: fc.constantFrom('One', 'Two', 'Çıkış', '---') }),
        {
          maxLength: 4,
        }
      ),
      // Whether the text opens with the document's own name, which the page says already.
      fc.boolean(),
    ],
    {
      // A version asked for by label while nothing is in force, one heading twice (its anchor numbered), and one
      // under another: the draws reach each only sometimes.
      examples: [
        ['v1', null, [], true],
        [
          'latest',
          '1',
          [
            { level: '##', text: 'One' },
            { level: '##', text: 'One' },
            { level: '###', text: 'Two' },
          ],
          false,
        ],
      ],
    }
  )(
    'shows the version asked for with its contents beside it, says when it is not the one in force, or is not found',
    async (version, inForce, headings, titled) => {
      legal.inForce = inForce
      // A code block's lines are never headings, however they start.
      legal.markdown = [
        `# ${titled ? LEGAL_DOCUMENTS[0].title : 'Another title'}`,
        '```',
        '## Not one',
        '```',
        ...headings.map(({ level, text }) => `${level} ${text}\n\nWords.`),
      ].join('\n\n')
      freshDom()
      requestHeaders.value = new Headers({ host: 'test-project.test' })
      const { default: DocumentVersionPage } = await import('@/app/docs/legal/[doc]/[version]/page')
      const doc = LEGAL_DOCUMENTS[0].key
      const label = labelled(version)
      let shown = true
      try {
        const node = await DocumentVersionPage({ params: Promise.resolve({ doc, version }) })
        render(<>{(await resolveServerTree(node as React.ReactNode)) as React.ReactNode}</>)
      } catch (error) {
        if ((error as Error).message !== 'NEXT_NOT_FOUND') throw error
        shown = false
      }
      const published = label === null || (label !== undefined && legal.published.includes(label))
      const found = published && !(label === null && inForce === null)
      expect(shown).toBe(published)
      if (!found) {
        cleanup()
        return
      }
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(titled ? 1 : 2)
      // Each second- and third-level heading listed behind the button, linking to its own anchor, until one is chosen.
      const contents = screen.queryByRole('button', { name: /^On this page/ })
      expect(contents === null).toBe(headings.length === 0)
      if (contents) {
        fireEvent.click(contents)
        const links = Array.from(
          (await screen.findByRole('navigation', { name: 'On this page' })).querySelectorAll('a')
        )
        expect(links).toHaveLength(headings.length)
        for (const link of links) {
          expect(document.getElementById(link.getAttribute('href')!.slice(1))).not.toBeNull()
        }
        fireEvent.click(links[0])
        await vi.waitFor(() => expect(contents.getAttribute('aria-expanded')).toBe('false'))
      }
      // An earlier or upcoming version says so, and points to the one in force.
      expect(screen.queryByRole('link', { name: 'Read the version in force' }) !== null).toBe(
        label !== null && inForce !== label
      )
      cleanup()
    }
  )
})
{%- endif %}

describe('the resumable acts', () => {
  test.prop(
    [
      fc.constantFrom('a', 'b'),
      fc.constantFrom('a', 'b'),
      fc.boolean(),
      fc.boolean(),
      fc.boolean(),
      fc.array(fc.string({ maxLength: 4 }), { maxLength: 3 }),
      fc.boolean(),
      fc.boolean(),
    ],
    // Everything else matching, fresh and stale, and another act's token: rare draws, pinned so each is always tried.
    {
      examples: [
        ['a', 'a', true, true, true, ['x'], false, false],
        ['a', 'a', true, true, false, ['x'], false, false],
        ['a', 'b', true, true, true, ['x'], false, false],
      ],
    }
  )(
    'run once, on return to the same page, for the act that asked, while fresh',
    async (asked, taken, storing, samePage, fresh, args, forged, uuidless) => {
      freshDom()
      window.history.replaceState(null, '', '/profile/sessions')
      // jsdom's own, put back after each example.
      const original =
        Object.getOwnPropertyDescriptor(window, 'sessionStorage') ??
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window), 'sessionStorage')!
      window.sessionStorage.clear()
      // Blocked storage, as a private window may have it.
      if (!storing)
        Object.defineProperty(window, 'sessionStorage', {
          configurable: true,
          get: () => {
            throw new Error('blocked')
          },
        })
      let next = ''
      const { result, unmount } = renderHook(() =>
        useResumableAct<string[]>(asked, () => {
          next = proveHere()
        })
      )
      // Where the browser has no randomUUID (an address served over plain http), the token is made another way.
      const uuid = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
      if (uuidless) Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
      try {
        await act(() => result.current(args))
      } finally {
        if (uuidless) Object.defineProperty(crypto, 'randomUUID', uuid ?? { value: undefined, configurable: true })
      }
      unmount()
      // Unarmed, the way to the prove page carries no act.
      expect(new URL(proveHere(), 'http://localhost').searchParams.get('next')).toBe('/profile/sessions')
      const back = new URL(new URL(next, 'http://localhost').searchParams.get('next')!, 'http://localhost')
      if (forged) back.searchParams.set('resume', 'forged')
      window.history.replaceState(null, '', `${samePage ? back.pathname : '/elsewhere'}${back.search}`)
      const now = Date.now()
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now + (fresh ? 0 : PENDING_ACT_LIFETIME_MS + 1))
      // The page mounting again is what resumes it.
      const resumed = vi.fn()
      try {
        renderHook(() => useResumableAct<string[]>(taken, resumed)).unmount()
      } finally {
        clock.mockRestore()
        Object.defineProperty(window, 'sessionStorage', original)
      }
      expect(resumed.mock.calls).toEqual(storing && asked === taken && samePage && fresh && !forged ? [[args]] : [])
      // Nothing to resume without a token on the address, or without an address at all.
      window.history.replaceState(null, '', '/profile/sessions')
      expect(takePendingAct(asked)).toBeNull()
      const real = window.location
      Object.defineProperty(window, 'location', { value: { href: '' }, writable: true, configurable: true })
      try {
        expect(takePendingAct(asked)).toBeNull()
      } finally {
        Object.defineProperty(window, 'location', { value: real, writable: true, configurable: true })
      }
    }
  )
})

describe('the pieces a page opens', () => {
  test.prop([fc.option(fc.constantFrom('Said beneath.'), { nil: null })])('say what a row is beneath it', (said) => {
    freshDom()
    render(<SettingsRow label="Row" description={said ?? undefined} />)
    expect(screen.queryByText('Said beneath.') !== null).toBe(said !== null)
  })

  test.prop([fc.constantFrom('/profile/emails', '/profile/emails/new', '/profile', '/webhooks'), fc.boolean()])(
    "head a profile page with its section, and what it's for",
    (path, described) => {
      freshDom()
      navigation.pathname = path
      const sections = [
        { href: '/profile/emails', label: 'Emails', ...(described ? { description: 'Where mail goes.' } : {}) },
        { href: '/webhooks', label: 'Webhooks' },
      ]
      render(<ProfileHeading sections={sections} />)
      expect(screen.queryByRole('heading', { name: 'Emails' }) !== null).toBe(path.startsWith('/profile/emails'))
      navigation.pathname = '/'
    }
  )

  test.prop([fc.constantFrom('/', '/profile', '/profile/tokens', '/applications/new', '/webhooks', '/profiles')])(
    "leave the footer off the profile's shell, which fills the window",
    (path) => {
      freshDom()
      navigation.pathname = path
      render(<SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={[]}{% endif %} />)
      const inShell = ['/profile', '/applications', '/webhooks'].some(
        (root) => path === root || path.startsWith(`${root}/`)
      )
      if (inShell) expect(screen.queryByRole('contentinfo')).toBeNull()
      navigation.pathname = '/'
    }
  )
{%- if legal %}

  test.prop([fc.boolean()])('preview a draft in the editor’s place', (previewing) => {
    freshDom()
    const version = {
      id: 'v1',
      document: LEGAL_DOCUMENTS[0].key,
      label: '1',
      requires_reacceptance: true,
      status: 'draft',
      note: '',
      effective_at: null,
      texts: [],
    } as never
    render(<LegalVersionEditor version={version} etag={null} texts={[]} languages={['en']} mayManage />)
    if (previewing) fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    expect(screen.getByRole('button', { name: 'Preview' }).getAttribute('aria-pressed')).toBe(String(previewing))
  })
{%- endif %}
})
