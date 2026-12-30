/// <reference types="vite/client" />
import { type Drawn } from '../../support/arbitraries'
import {
  type Answers,
  EMPTY_WORLD,
  FULL_WORLD,
  type Visitor,
  type World,
  allDownBut,
  backend,
  world,
} from '../../support/backend'
import { freshDom } from '../../support/dom'
import { requestCookies, requestHeaders } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { render } from '@testing-library/react'
import fc from 'fast-check'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// Applications switched off, a legal document missing or only in English, and sign-in through providers
// only: none is drawn by the backend.
const project = vi.hoisted(() => ({
  applications: true,
{%- if cookiecutter.social_login != "excluded" %}
  passwords: true,
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  legal: 'translated' as 'translated' | 'in another language' | 'unwritten',
{%- endif %}
}))
vi.mock('@/lib/access', async (actual) => ({
  ...(await actual<typeof import('@/lib/access')>()),
  applicationsAreOn: () => project.applications,
}))
{%- if cookiecutter.social_login != "excluded" %}
vi.mock('@/lib/passwords', () => ({ passwordsSignIn: () => project.passwords }))
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
// The document in a language other than the reader's, even where the project speaks one only.
const otherThan = vi.hoisted(() => (language: string) => (language === 'en' ? 'xx' : 'en'))
// The version in force as the API answers it, the rest of the API as the drawn backend does.
vi.mock('@/lib/serverApi', async (actual) => {
  const real = await actual<typeof import('@/lib/serverApi')>()
  return {
    serverApi: async () => {
      const api = await real.serverApi()
      api.currentDocument = (async (key: string, language = 'en') => ({
        data:
          project.legal === 'unwritten'
            ? undefined
            : {
                key,
                label: '1',
                requires_reacceptance: true,
                effective_at: null,
                published_at: '2026-01-01T00:00:00Z',
                language: project.legal === 'in another language' ? otherThan(language) : language,
                markdown: '# Terms',
              },
      })) as unknown as typeof api.currentDocument
      return api
    },
  }
})
{%- endif %}

// Globbed rather than listed: a route added without an entry in a list is exactly the route nothing
// here would have said anything about.
const pages = import.meta.glob('../../../src/app/**/page.tsx')

const routes = Object.entries(pages).map(([file, load]) => ({
  route: file.replace('../../../src/app/', '').replace('/page.tsx', '').replace('page.tsx', ''),
  load: load as () => Promise<{
    default: (props: never) => unknown
    generateMetadata?: (props: never) => Promise<unknown>
  }>,
}))

// One value, or the same field repeated in the address, which Next hands over as a list.
const repeatable = (value: fc.Arbitrary<string>) =>
  fc.option(fc.oneof(value, fc.array(value, { minLength: 1, maxLength: 2 })), { nil: undefined })

// Every address-bar field some route reads, each drawn present or absent.
const asked = fc.record(
  {
    page: fc.integer({ min: 1, max: 50 }).map(String),
    next: fc.constantFrom('/profile', '/applications', 'https://elsewhere.test/'),
    code: repeatable(fc.oneof(fc.constant(' '), fc.stringMatching(/^[A-Z]{4}-[A-Z]{4}$/))),
    error: repeatable(fc.constantFrom('cancelled', 'logins_closed', 'unknown')),
    error_process: repeatable(fc.constantFrom('connect', 'login')),
    proved: fc.constantFrom('1', '0'),
    client_id: fc.stringMatching(/^[A-Za-z0-9]{8}$/),
    scope: fc.subarray(['users.view_user', 'openid', 'users.manage_user']).map((scopes) => scopes.join(' ')),
    // A listing's search, and the people its pickers narrow it to, by id or left blank.
    search: repeatable(fc.constantFrom(' ', 'ada', ' ada ')),
    user: repeatable(fc.oneof(fc.constant(''), fc.uuid())),
    owner: repeatable(fc.oneof(fc.constant(''), fc.uuid())),
    person: repeatable(fc.oneof(fc.constant(''), fc.uuid())),
    impersonator: repeatable(fc.oneof(fc.constant(''), fc.uuid())),
  },
  { requiredKeys: [] }
)

type Given = {
  applications: boolean
{%- if cookiecutter.social_login != "excluded" %}
  passwords: boolean
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  legal: typeof project.legal
{%- endif %}
  visitor: Visitor
  answering: Answers
  id: string
  secret: string
  doc: string
  feature: string
  cookie: boolean
  asked: Drawn<typeof asked>
  w: World
}

async function visit(route: (typeof routes)[number], given: Given) {
  freshDom()
  project.applications = given.applications
{%- if cookiecutter.social_login != "excluded" %}
  project.passwords = given.passwords
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  project.legal = given.legal
{%- endif %}
  requestHeaders.value = new Headers({
    host: 'test-project.test',
    ...(given.cookie ? { cookie: 'sessionid=abc' } : {}),
  })
  requestCookies.value = given.cookie ? { sessionid: 'abc' } : {}
  vi.stubGlobal('fetch', backend(given.w, given.visitor, given.answering) as unknown as typeof fetch)
  // What its folders name and nothing else, as Next hands it over.
  const held: Record<string, string> = { id: given.id, key: given.secret, doc: given.doc, name: given.feature }
  const named = [...route.route.matchAll(/\[(\w+)\]/g)].map(([, name]) => [name, held[name]])
  const params = Promise.resolve(Object.fromEntries(named))
  const searchParams = Promise.resolve(given.asked)
  try {
    const { default: Page, generateMetadata } = await route.load()
    await generateMetadata?.({ params } as never)
    const node = await Page({ params, searchParams } as never)
    const { container } = render(<>{(await resolveServerTree(node as React.ReactNode)) as React.ReactNode}</>)
    return { stopped: false, markup: container.innerHTML }
  } catch (error) {
    // notFound() and redirect() are how a route stops a render; a gate that fired is an answer.
    const message = (error as Error).message
    if (message !== 'NEXT_NOT_FOUND' && !message.startsWith('NEXT_REDIRECT')) {
      throw new Error(`${route.route}: ${message}`, { cause: error })
    }
    return { stopped: true, markup: '' }
  }
}

const given = fc.record({
  applications: fc.boolean(),
{%- if cookiecutter.social_login != "excluded" %}
  passwords: fc.boolean(),
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  legal: fc.constantFrom<Given['legal']>('translated', 'in another language', 'unwritten'),
{%- endif %}
  visitor: fc.constantFrom<Visitor>('anonymous', 'member', 'staff', 'superuser', 'finishing signup', 'owing a factor'),
  answering: fc.constantFrom<Answers>('everything', 'no collections', 'nothing at all'),
  id: fc.uuid(),
  secret: fc.stringMatching(/^[A-Za-z0-9:_-]{1,40}$/),
  doc: fc.constantFrom('terms-of-service', 'privacy-policy', 'no-such-document'),
  // A feature the project declares, and one it doesn't.
  feature: fc.constantFrom('webhooks', 'no-such-feature'),
  cookie: fc.boolean(),
  asked,
  w: world,
})

const ASKED_ONCE: Given['asked'] = {
  page: '2',
  next: '/profile',
  code: 'ABCD-EFGH',
  error: 'cancelled',
  error_process: 'connect',
  proved: '1',
  client_id: 'abcdefgh',
  scope: 'openid users.view_user',
  search: ' ada ',
  user: 'u2',
  owner: 'u3',
  person: 'u2',
  impersonator: 'u1',
}
const ASKED_REPEATED: Given['asked'] = {
  next: 'https://elsewhere.test/',
  code: ['ABCD-EFGH', ' '],
  error: ['logins_closed', 'unknown'],
  error_process: ['login', 'connect'],
  proved: '0',
  scope: 'users.manage_user',
  search: ['ada', 'bo'],
  user: ['u2', 'u3'],
  owner: '',
  person: ['u2', 'u3'],
  impersonator: ['u1'],
}
const VISITORS: Visitor[] = ['anonymous', 'member', 'staff', 'superuser', 'finishing signup', 'owing a factor']
const ANSWERS: Answers[] = ['everything', 'no collections', 'nothing at all']
const BASE: Given = {
  applications: true,
{%- if cookiecutter.social_login != "excluded" %}
  passwords: true,
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  legal: 'translated',
{%- endif %}
  visitor: 'member',
  answering: 'everything',
  id: FULL_WORLD.people[0]?.id ?? FULL_WORLD.me.id,
  secret: 'abc',
  doc: 'terms-of-service',
  feature: 'webhooks',
  cookie: true,
  asked: {},
  w: FULL_WORLD,
}
// Every visitor against a full and an empty backend in each way it answers, and each state a world holds one of:
// pinned, so every page's branches are reached every run, not only on the draws that happen to.
const CANONICAL: [Given][] = [
  ...VISITORS.flatMap((visitor) =>
    ANSWERS.flatMap((answering) => [FULL_WORLD, EMPTY_WORLD].map((w): [Given] => [{ ...BASE, visitor, answering, w }]))
  ),
  ...(['open', 'closed', 'unreachable'] as const).map((signup): [Given] => [
    { ...BASE, visitor: 'anonymous', cookie: false, w: { ...FULL_WORLD, signup } },
  ]),
  ...(['active', 'unset', 'needs proof', 'refused'] as const).map((totp): [Given] => [
    { ...BASE, w: { ...FULL_WORLD, totp } },
  ]),
{%- if cookiecutter.legal_documents != "excluded" %}
  ...(['in another language', 'unwritten'] as const).map((legal): [Given] => [{ ...BASE, legal }]),
{%- endif %}
  ...(['privacy-policy', 'no-such-document'] as const).map((doc): [Given] => [{ ...BASE, doc }]),
  [{ ...BASE, applications: false }],
{%- if cookiecutter.data_export != "excluded" and cookiecutter.personal_access_tokens != "excluded" %}
  // Exports switched off, with one staff prepared still there and with none.
  [{ ...BASE, w: { ...FULL_WORLD, people: [] } }],
  [{ ...BASE, w: { ...FULL_WORLD, people: [], tokens: [] } }],
{%- endif %}
  [{ ...BASE, cookie: false }],
  // Staff granted nothing: they read the admin's lists without acting on what they read.
  [{ ...BASE, visitor: 'staff', w: { ...FULL_WORLD, me: { ...FULL_WORLD.me, permissions: [] } } }],
  // Every read down but the account's: each staff page past its gate meets a failed read, the staff pages' own
  // included, which the drawn `down` never reaches.
  [{ ...BASE, visitor: 'superuser', w: { ...FULL_WORLD, down: allDownBut('/v0/users/me/') } }],
  // And the declared features with it, so a feature's own page meets its failed grants rather than a 404.
  [
    {
      ...BASE,
      visitor: 'superuser',
      w: { ...FULL_WORLD, down: allDownBut('/v0/users/me/', '/v0/feature-grants/declared/') },
    },
  ],
{%- if cookiecutter.invitations != "excluded" %}
  // An invitation there, whose groups can't be read.
  [
    {
      ...BASE,
      visitor: 'superuser',
      w: { ...FULL_WORLD, down: allDownBut('/v0/users/me/', '/v0/invitations/i1/') },
    },
  ],
{%- endif %}
  // Every address-bar field present, once as one value and once repeated, to whoever is asking.
  ...(['anonymous', 'member', 'staff'] as const).flatMap((visitor) =>
    [ASKED_ONCE, ASKED_REPEATED].map((asked): [Given] => [{ ...BASE, visitor, asked }])
  ),
{%- if cookiecutter.social_login != "excluded" %}
  ...(['anonymous', 'member'] as const).map((visitor): [Given] => [{ ...BASE, visitor, passwords: false }]),
{%- endif %}
]

describe('every route', () => {
  beforeAll(async () => {
    // The first import of each is ten times the rest.
    await Promise.all(routes.map((route) => route.load()))
  })

  test('is found by the sweep at all', () => {
    expect(routes.length).toBeGreaterThan(30)
  })

  // The pinned inputs on top of the usual draws, which they would otherwise take the place of.
  test.prop([given], { examples: CANONICAL, numRuns: CANONICAL.length + 25 })(
    'renders or stops the render as Next does, whoever asks and whatever the backend answers',
    async (g) => {
      for (const route of routes) {
        const visited = await visit(route, g)
        expect(visited.stopped || visited.markup.length > 0, route.route).toBe(true)
      }
      // Vitest gives up on a worker that lets nothing else run for a minute, and this can take one.
      await new Promise((resolve) => setImmediate(resolve))
    }
  )

  // The login page is drawn rarely enough that a run can miss a side of the passkey switch.
  it.each([true, false])(
    'shows a stranger the login page with passkeys signing in on their own or not: %s',
    async (passkeys) => {
      const [drawn] = fc.sample(given, { numRuns: 1, seed: 1 })
      const login = routes.filter((route) => route.route === 'auth/login')
      expect(login).toHaveLength(1)
      const stranger = { ...drawn, visitor: 'anonymous' as const, answering: 'everything' as const }

      const visited = await visit(login[0], { ...stranger, w: { ...drawn.w, passkeys } })

      expect(visited.stopped).toBe(false)
      expect(visited.markup.length).toBeGreaterThan(0)
    }
  )

{%- if cookiecutter.social_login == "excluded" %}

  // A stranger at the signup page is drawn rarely enough that a run can miss a side of the switch.
  it.each([{ signup: 'open' }, { signup: 'closed' }] as const)(
    'shows a stranger the signup page only while it is open: $signup',
    async (at) => {
      const [drawn] = fc.sample(given, { numRuns: 1, seed: 1 })
      const signup = routes.filter((route) => route.route === 'auth/signup')
      expect(signup).toHaveLength(1)
      const stranger = { ...drawn, visitor: 'anonymous' as const, answering: 'everything' as const }

      const visited = await visit(signup[0], { ...stranger, w: { ...drawn.w, signup: at.signup } })

      expect(visited.stopped).toBe(at.signup === 'closed')
      expect(visited.markup.includes('type="password"')).toBe(at.signup === 'open')
    }
  )
{%- else %}

  // A stranger at the signup page is drawn rarely enough that a run can miss a side of either switch.
  it.each([
    { signup: 'open', passwords: true },
    { signup: 'open', passwords: false },
    { signup: 'closed', passwords: true },
  ] as const)('shows a stranger the signup page only while it is open: $signup, passwords $passwords', async (at) => {
    const [drawn] = fc.sample(given, { numRuns: 1, seed: 1 })
    const signup = routes.filter((route) => route.route === 'auth/signup')
    expect(signup).toHaveLength(1)
    const stranger = {
      ...drawn,
      passwords: at.passwords,
      visitor: 'anonymous' as const,
      answering: 'everything' as const,
    }

    const visited = await visit(signup[0], { ...stranger, w: { ...drawn.w, signup: at.signup } })

    expect(visited.stopped).toBe(at.signup === 'closed')
    expect(visited.markup.includes('type="password"')).toBe(at.signup === 'open' && at.passwords)
  })
{%- endif %}
})
