import AnnouncementPage from '@/app/admin/announcements/[id]/page'
import NewAnnouncementPage from '@/app/admin/announcements/new/page'
import AnnouncementsPage from '@/app/admin/announcements/page'
{% if cookiecutter.legal_documents != "excluded" -%}
import DocumentVersionPage from '@/app/admin/documents/[id]/page'
import DocumentsPage from '@/app/admin/documents/page'
{% endif -%}
import EmailDomainListPage from '@/app/admin/email-domains/[id]/page'
import NewEmailDomainListPage from '@/app/admin/email-domains/new/page'
import EmailDomainsPage from '@/app/admin/email-domains/page'
import GroupPage from '@/app/admin/groups/[id]/page'
import NewGroupPage from '@/app/admin/groups/new/page'
import GroupsPage from '@/app/admin/groups/page'
import LabelPage from '@/app/admin/labels/[id]/page'
import NewLabelPage from '@/app/admin/labels/new/page'
import LabelsPage from '@/app/admin/labels/page'
import PersonPage from '@/app/admin/people/[id]/page'
import PeoplePage from '@/app/admin/people/page'
import ScheduledTaskPage from '@/app/admin/scheduled-tasks/[name]/page'
import ScheduledTasksPage from '@/app/admin/scheduled-tasks/page'
import SiteSettingsPage from '@/app/admin/settings/page'
{% if cookiecutter.social_login != "excluded" -%}
import CallbackCompletePage from '@/app/auth/callback-complete/page'
import CompleteSignupPage from '@/app/auth/complete-signup/page'
{% endif -%}
import DeletionScheduledPage from '@/app/auth/deletion-scheduled/page'
import LoginPage from '@/app/auth/login/page'
import ProvePage from '@/app/auth/prove/page'
{% if cookiecutter.social_login != "excluded" -%}
import ProviderErrorPage from '@/app/auth/provider-error/page'
{% endif -%}
{% if cookiecutter.invitations != "excluded" and cookiecutter.social_login != "excluded" -%}
import SignupEmailSentPage from '@/app/auth/signup-email-sent/page'
{% endif -%}
{% if cookiecutter.invitations != "excluded" -%}
import SignupPage from '@/app/auth/signup/page'
{% endif -%}
import TwoFactorPage from '@/app/auth/two-factor/page'
{% if cookiecutter.invitations != "excluded" and cookiecutter.social_login != "excluded" -%}
import VerifyEmailRequiredPage from '@/app/auth/verify-email-required/page'
{% endif -%}
{% if cookiecutter.legal_documents != "excluded" -%}
import PublishedVersionPage from '@/app/docs/legal/[doc]/[version]/page'
import DocumentPage from '@/app/docs/legal/[doc]/page'
{% endif -%}
import HomePage from '@/app/page'
import ActivityPage from '@/app/profile/(tabs)/activity/page'
import ProfileDetailsPage from '@/app/profile/(tabs)/details/page'
import NotificationSettingsPage from '@/app/profile/(tabs)/notification-settings/page'
import NotificationsPage from '@/app/profile/(tabs)/notifications/page'
import SettingsPage from '@/app/profile/(tabs)/settings/page'
import ProfileTwoFactorPage from '@/app/profile/(tabs)/two-factor/page'
{%- if cookiecutter.legal_documents != "excluded" %}
import { languages } from '@/i18n/config'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}
{%- endif %}

import {
  FULL_WORLD,
  ONE_OFF_DRAFT,
  ONE_OFF_SENT,
  type Visitor,
  type World,
  backend,
  world,
} from '../../support/backend'
import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// The sweep in routes.property draws everything at once, so a page's body behind several gates is one
// example in dozens. Here each page is opened past its gates, varying only what that page reads.
const project = vi.hoisted(() => ({
  applications: true,
  mfa: true,
{%- if cookiecutter.social_login != "excluded" %}
  // Null for the project's own setting; a page that turns on it is drawn both ways here.
  passwords: null as boolean | null,
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  legal: 'translated' as 'translated' | 'in another language' | 'unwritten',
{%- endif %}
}))
vi.mock('@/lib/access', async (actual) => ({
  ...(await actual<typeof import('@/lib/access')>()),
  applicationsAreOn: () => project.applications,
  mfaIsOn: () => project.mfa,
}))
{%- if cookiecutter.social_login != "excluded" %}
vi.mock('@/lib/passwords', async (actual) => {
  const real = await actual<typeof import('@/lib/passwords')>()
  return { passwordsSignIn: () => project.passwords ?? real.passwordsSignIn() }
})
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

// Read in English, so a page's words can be looked for; the legal property draws the language itself.
// The webhooks page, where this project has one.
const webhookPages = Object.values(
  import.meta.glob('../../../src/app/webhooks/page.tsx', { eager: true, import: 'default' })
) as ((props: never) => unknown)[]

// Globbed rather than imported, as the webhook pages are: a project generated without the OAuth provider has none.
const PROVIDER = import.meta.glob(
  [
    '../../../src/app/admin/app-approvals/[[]id]/page.tsx',
    '../../../src/app/admin/app-approvals/page.tsx',
    '../../../src/app/applications/[[]id]/page.tsx',
    '../../../src/app/applications/layout.tsx',
    '../../../src/app/applications/page.tsx',
    '../../../src/app/auth/oauth/authorize/page.tsx',
    '../../../src/app/device/page.tsx',
  ],
  { eager: true, import: 'default' }
) as Record<string, (props: never) => unknown>
const providerPage = (path: string) => PROVIDER[`../../../src/app/${path}`] as (props: never) => unknown
const ReviewPage = providerPage('admin/app-approvals/[id]/page.tsx')
const ReviewsPage = providerPage('admin/app-approvals/page.tsx')
const ApplicationPage = providerPage('applications/[id]/page.tsx')
const ApplicationsLayout = providerPage('applications/layout.tsx')
const ApplicationsPage = providerPage('applications/page.tsx')
const OAuthAuthorizePage = providerPage('auth/oauth/authorize/page.tsx')
const DevicePage = providerPage('device/page.tsx')
const hasProvider = Object.keys(PROVIDER).length > 0

const answered = world.map((w) => ({ ...w, me: { ...w.me, language: 'en' as const }, down: [] as number[] }))

async function open(
  page: (props: never) => unknown,
  props: object,
  fetcher: typeof fetch,
  cookie = true,
  host = 'test-project.test'
) {
  freshDom()
  requestHeaders.value = new Headers({ host, ...(cookie ? { cookie: 'sessionid=abc' } : {}) })
  requestCookies.value = cookie ? { sessionid: 'abc' } : {}
  vi.stubGlobal('fetch', fetcher)
  try {
    const node = await page(props as never)
    render(<>{(await resolveServerTree(node as React.ReactNode)) as React.ReactNode}</>)
    return 'shown'
  } catch (error) {
    const message = (error as Error).message
    if (message === 'NEXT_NOT_FOUND') return 'not found'
    if (message.startsWith('NEXT_REDIRECT')) return 'redirected'
    throw error
  }
}

const staff = (w: World) => backend(w, 'superuser', 'everything') as unknown as typeof fetch
// The same backend with the reads matching `failing` down, while the rest answer.
const without = (served: typeof fetch, failing: RegExp | null) =>
  (async (input: RequestInfo | URL) =>
    failing?.test(new URL(input instanceof Request ? input.url : String(input)).pathname)
      ? new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } })
      : served(input)) as typeof fetch

describe.runIf(hasProvider)('the device page', () => {
  // One property per case: no code yet, a code nobody knows, a code a device showed.
  for (const situation of ['no code', 'unknown', 'known'] as const)
    test.prop([
      answered,
      fc.oneof(
        fc.stringMatching(/^[A-Z]{4}-[A-Z]{4}$/),
        fc.array(fc.stringMatching(/^[A-Z]{4}-[A-Z]{4}$/), { minLength: 1, maxLength: 2 })
      ),
    ])(
      `asks for a code, says when one is unknown, and asks the device's question for a known one: ${situation}`,
      async (drawn, typed) => {
        const code = situation === 'no code' ? undefined : typed
        const shown = drawn.device ?? {
          application_name: 'Notes',
          application_description: '',
          scopes: [],
          user_code: 'ABCD-EFGH',
        }
        const w = { ...drawn, device: situation === 'unknown' ? null : shown }
        project.applications = true
        expect(await open(DevicePage, { searchParams: Promise.resolve({ code }) }, staff(w))).toBe('shown')
        const given = Array.isArray(code) ? code[0] : code
        if (given && w.device) expect(screen.getByText(new RegExp(w.device.user_code))).toBeTruthy()
        else expect(screen.queryByText(/That code is wrong/) !== null).toBe(Boolean(given))
      }
    )

  test('is not there without applications', async () => {
    project.applications = false
    expect(await open(DevicePage, { searchParams: Promise.resolve({}) }, staff(fc.sample(answered, 1)[0]))).toBe(
      'not found'
    )
    expect(await open(ApplicationsLayout, { children: null }, staff(fc.sample(answered, 1)[0]))).toBe('not found')
    project.applications = true
  })
})

describe('the home page', () => {
  test.prop([answered, fc.constantFrom<Visitor>('anonymous', 'member', 'staff', 'superuser'), fc.boolean()])(
    'links to the admin only for whoever has a part of it to see',
    async (w, visitor, applications) => {
      project.applications = applications
      const me = { ...w.me, permissions: [] as World['me']['permissions'] }
      expect(await open(HomePage, {}, backend({ ...w, me }, visitor, 'everything') as unknown as typeof fetch)).toBe(
        'shown'
      )
      // Staff read everybody and the settings; a superuser does both whatever the applications.
      expect(screen.queryByRole('link', { name: 'Admin' }) !== null).toBe(
        visitor === 'staff' || visitor === 'superuser'
      )
      project.applications = true
    }
  )
})

// The applications to review, one of them, and an application, each by what came back.
async function theApplicationPages(w: World, failing: RegExp | null, sideReadsDown: boolean) {
  expect(await open(ReviewsPage, { searchParams: Promise.resolve({}) }, without(staff(w), failing))).toBe('shown')
  for (const review of sideReadsDown ? [] : w.reviews)
    expect(screen.getAllByText(review.name).length).toBeGreaterThan(0)
  expect(await open(ReviewPage, { params: Promise.resolve({ id: '1' }) }, without(staff(w), failing))).toBe('shown')
  expect(await open(ApplicationPage, { params: Promise.resolve({ id: '1' }) }, without(staff(w), failing))).toBe(
    'shown'
  )
  // And one that left out what the API document lets it leave out.
  const bare = w.applications.map(({ requested_scopes: _scopes, authorization_grant_type: _grant, ...rest }) => rest)
  expect(
    await open(
      ApplicationPage,
      { params: Promise.resolve({ id: '1' }) },
      staff({ ...w, applications: bare as World['applications'] })
    )
  ).toBe('shown')
}

describe('the staff pages', () => {
  // Each case every run, as [MFA on, what the backend says, they have one, the viewer manages people]: off, unread,
  // none required, required now with one (managed and only read), and required from a day without one.
  const FACTORS = [
    [false, null, true, true],
    [true, null, true, true],
    [true, { required: false, required_from: null, reason: null }, false, true],
    [true, { required: true, required_from: null, reason: 'policy' }, true, true],
    [true, { required: true, required_from: null, reason: 'policy' }, true, false],
    [true, { required: true, required_from: '2027-01-15', reason: 'setting' }, false, true],
  ] as const
  test.prop([answered, fc.uuid()])(
    "show a person's two-factor, and offer a manager the reset of somebody else's who has one",
    async (w, id) => {
      for (const [mfa, factor, has, manages] of FACTORS) {
        project.mfa = mfa
        const person = {
          ...(w.people[0] ?? w.me),
          id,
          second_factor: { required: false, required_from: null, reason: null, ...factor, has },
        }
        const me = {
          ...w.me,
          id: `${id}x`,
          permissions: (manages ? ['users:manage:user'] : []) as World['me']['permissions'],
        }
        const asked = without(
          backend({ ...w, people: [person], me } as World, 'staff', 'everything') as unknown as typeof fetch,
          factor ? null : /\/second-factor\/$/
        )
        expect(await open(PersonPage, { params: Promise.resolve({ id }) }, asked)).toBe('shown')
        expect(screen.queryByText('Two-factor required') !== null).toBe(mfa && factor !== null)
        if (factor?.required_from) expect(screen.getByText('From January 15, 2027')).toBeTruthy()
        expect(screen.queryByRole('button', { name: 'Reset 2FA' }) !== null).toBe(
          mfa && factor !== null && has && manages
        )
      }
      project.mfa = true
    }
  )

  test.prop([answered, fc.uuid(), fc.boolean()])(
    "reset a person's two-factor once the manager confirms, or say why not",
    async (w, id, goes) => {
      const person = { ...(w.people[0] ?? w.me), id, second_factor: { ...w.me.second_factor, has: true } }
      const me = { ...w.me, id: `${id}x`, permissions: ['users:manage:user'] as World['me']['permissions'] }
      const served = backend({ ...w, people: [person], me } as World, 'staff', 'everything') as unknown as typeof fetch
      expect(await open(PersonPage, { params: Promise.resolve({ id }) }, served)).toBe('shown')
      fireEvent.click(screen.getByRole('button', { name: 'Reset 2FA' }))
      const confirm = await screen.findByRole('button', { name: 'Reset' })
      vi.stubGlobal('fetch', goes ? served : vi.fn(async () => Response.json({ detail: 'no' }, { status: 403 })))
      fireEvent.click(confirm)
      if (goes) await waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      else await waitFor(() => expect(toast.error).toHaveBeenCalled())
    }
  )

  test.prop([answered, fc.uuid()])(
    "show a person to a manager who isn't staff, without asking for what only staff read",
    async (w, id) => {
      const person = w.people[0] ?? { ...w.me, id }
      const me = { ...w.me, permissions: ['users:manage:user'] as World['me']['permissions'] }
      const asked = backend({ ...w, people: [person], me }, 'member', 'everything') as unknown as typeof fetch
      expect(await open(PersonPage, { params: Promise.resolve({ id }) }, asked)).toBe('shown')
      expect(screen.queryByRole('region', { name: 'Features' })).toBeNull()
    }
  )

  // Each case every run: in groups, in none, and in groups while the listing is down.
  test.prop([
    answered,
    fc.uuid(),
    fc.uniqueArray(fc.record({ id: fc.uuid(), name: fc.stringMatching(/^Team[a-z]{3,8}$/) }), {
      selector: (group) => group.name,
      minLength: 1,
      maxLength: 3,
    }),
  ])('show a manager the groups a person is in, by name, or none when the listing fails', async (w, id, drawn) => {
    const groups = drawn.map((group) => ({
      ...group,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }))
    const me = { ...w.me, id: `${id}x`, permissions: ['users:manage:user'] as World['me']['permissions'] }
    for (const [inGroups, listingDown] of [
      [true, false],
      [false, false],
      [true, true],
    ]) {
      const person = { ...(w.people[0] ?? w.me), id, groups: inGroups ? groups.map((group) => group.id) : [] }
      const served = without(
        staff({ ...w, groups, people: [person], me } as World),
        listingDown ? /\/v0\/groups\/$/ : null
      )
      expect(await open(PersonPage, { params: Promise.resolve({ id }) }, served)).toBe('shown')
      for (const group of groups) expect(screen.queryByText(group.name) !== null).toBe(inGroups && !listingDown)
    }
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  // Each case every run, as [the photo, the version read, the viewer manages people].
  test.prop([answered, fc.uuid()])('offer whoever manages people to take down a photo there', async (w, id) => {
    for (const [photo, etag, manages] of [
      ['/v0/users/u1/photo/?v=1', '"1"', true],
      ['/v0/users/u1/photo/?v=1', '"1"', false],
      ['/v0/users/u1/photo/?v=1', null, true],
      [null, '"1"', true],
    ] as const) {
      const person = { ...(w.people[0] ?? w.me), id, photo, is_superuser: false }
      const permissions = (manages ? ['users:manage:user'] : []) as World['me']['permissions']
      const me = { ...w.me, id: `${id}x`, is_superuser: false, permissions }
      const served = backend({ ...w, people: [person], me } as World, 'staff', 'everything') as unknown as typeof fetch
      const versioned = (async (input: RequestInfo | URL) => {
        const answer = await served(input)
        const headers = new Headers(answer.headers)
        headers.delete('ETag')
        if (etag) headers.set('ETag', etag)
        return new Response(answer.body, { status: answer.status, headers })
      }) as typeof fetch
      expect(await open(PersonPage, { params: Promise.resolve({ id }) }, versioned)).toBe('shown')
      expect(screen.queryByRole('button', { name: 'Remove photo' }) !== null).toBe(Boolean(photo && etag && manages))
    }
  })
{%- endif %}

  // The side reads failing too: the listing, the scopes and the permissions, each shown as none.
  // One property per relation, with the side reads answering and failing.
  for (const relation of ['manages them', 'reads them', 'is them'] as const)
    for (const sideReadsDown of [false, true])
      test.prop([answered, fc.uuid()])(
        `show the applications to review, one of them, the people, and a person, each by what came back: ${relation}${sideReadsDown ? ', side reads down' : ''}`,
        async (w, id) => {
          project.applications = true
          const failing = sideReadsDown
            ? /oauth-application-reviews\/$|delegatable-scopes|users\/permissions|\/v0\/users\/$|\/v0\/groups\/$/
            : null
          if (hasProvider) await theApplicationPages(w, failing, sideReadsDown)
          // Somebody else, managed or only read, or the one looking, who never manages their own account.
          const person = w.people[0] ?? { ...w.me, id }
          const me = {
            ...w.me,
            id: relation === 'is them' ? person.id : w.me.id,
            permissions: (relation === 'reads them' ? [] : ['users:manage:user']) as World['me']['permissions'],
          }
          expect(await open(PeoplePage, { searchParams: Promise.resolve({}) }, without(staff(w), failing))).toBe(
            'shown'
          )
          for (const each of sideReadsDown ? [] : w.people)
            expect(screen.getAllByText(each.email).length).toBeGreaterThan(0)
          const asked = staff({ ...w, people: [person], me })
          expect(await open(PersonPage, { params: Promise.resolve({ id }) }, without(asked, failing))).toBe('shown')
          const said = { 'manages them': null, 'reads them': /not change it/, 'is them': /This is you/ }[relation]
          if (said) expect(screen.getByText(said)).toBeTruthy()
          else expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
        }
      )
})
{%- if cookiecutter.legal_documents != "excluded" %}

describe('a legal document', () => {
  test.prop([
    fc.constantFrom('terms-of-service', 'privacy-policy'),
    fc.constantFrom<typeof project.legal>('translated', 'in another language', 'unwritten'),
    // Every language this project speaks, which may be English alone.
    fc.constantFrom(...languages),
  ])(
    "is shown in the reader's language, else in English saying so, else as not written yet",
    async (doc, legal, language) => {
      project.legal = legal
      const w = { ...fc.sample(answered, 1)[0], me: { ...fc.sample(answered, 1)[0].me, language } }
      expect(
        await open(
          DocumentPage,
          { params: Promise.resolve({ doc }) },
          backend(w, 'member', 'everything') as unknown as typeof fetch
        )
      ).toBe('shown')
      expect(screen.queryByRole('article') !== null || document.querySelector('article') !== null).toBe(
        legal !== 'unwritten'
      )
      // Looked for by place, not words: a language still untranslated has the notices empty. A written one says
      // since when it is in force under its title, and one in another language says so above it too.
      expect(document.querySelectorAll('header > p, article > p.border-l-2')).toHaveLength(
        { unwritten: 0, translated: 1, 'in another language': 2 }[legal]
      )
    }
  )

  // Pinned rather than drawn: only a backend that has no such version reaches it.
  test.prop([fc.constantFrom('terms-of-service', 'privacy-policy'), fc.stringMatching(/^[0-9.]{1,8}$/)])(
    'is no page at a version the API does not have',
    async (doc, label) => {
      expect(
        await open(
          PublishedVersionPage,
          { params: Promise.resolve({ doc, version: `v${label}` }) },
          backend(fc.sample(answered, 1)[0], 'member', 'nothing at all') as unknown as typeof fetch
        )
      ).toBe('not found')
    }
  )
})

describe('the legal documents in the admin', () => {
  test.prop([answered])('are not there while the project has none', async (w) => {
    vi.mocked(legalDocuments).mockResolvedValueOnce([])
    expect(await open(DocumentsPage, {}, backend(w, 'staff', 'everything') as unknown as typeof fetch)).toBe(
      'not found'
    )
  })

  test.prop([answered])(
    'list every version staff may read, and open one of a document the web app lists',
    async (w) => {
      const staff = backend(w, 'staff', 'everything') as unknown as typeof fetch
      expect(await open(DocumentsPage, {}, staff)).toBe('shown')
      // The drawn backend answers the same versions for each document.
      for (const version of w.legalVersions)
        expect(screen.getAllByText(`Version ${version.label}`).length).toBeGreaterThanOrEqual(2)

      for (const version of w.legalVersions.slice(0, 1)) {
        const listed = ['terms-of-service', 'privacy-policy'].includes(version.document)
        expect(await open(DocumentVersionPage, { params: Promise.resolve({ id: version.id }) }, staff)).toBe(
          listed ? 'shown' : 'not found'
        )
      }
      // A read that carries no list of versions is a document with none yet.
      expect(await open(DocumentsPage, {}, backend(w, 'staff', 'no collections') as unknown as typeof fetch)).toBe(
        'shown'
      )
      expect(screen.getAllByText('No versions yet.')).toHaveLength(2)
      // A superuser may write them too, a draft included: a draft is started from the version published, else empty.
      const superuser = backend(w, 'superuser', 'everything') as unknown as typeof fetch
      expect(await open(DocumentsPage, {}, superuser)).toBe('shown')
      expect(screen.getAllByRole('button', { name: 'New draft' })).toHaveLength(2)
      for (const version of w.legalVersions.slice(0, 1))
        if (['terms-of-service', 'privacy-policy'].includes(version.document)) {
          expect(await open(DocumentVersionPage, { params: Promise.resolve({ id: version.id }) }, superuser)).toBe(
            'shown'
          )
          expect(screen.queryAllByRole('button', { name: 'Publish' })).toHaveLength(version.status === 'draft' ? 1 : 0)
        }
      expect(await open(DocumentsPage, {}, backend(w, 'member', 'everything') as unknown as typeof fetch)).toBe(
        'not found'
      )
    }
  )

  test.prop([answered])('opens no version whose text could not be read, rather than opening it empty', async (w) => {
    const version = {
      id: 'v-unreadable',
      document: 'terms-of-service',
      label: '1',
      requires_reacceptance: true,
      note: '',
      status: 'draft',
      effective_at: null,
      texts: [{ id: 't-unreadable', language: languages[0] }],
      created_at: w.me.created_at,
      updated_at: w.me.updated_at,
    }
    const superuser = backend(
      { ...w, legalVersions: [version] } as World,
      'superuser',
      'everything'
    ) as unknown as typeof fetch
    expect(
      await open(
        DocumentVersionPage,
        { params: Promise.resolve({ id: version.id }) },
        without(superuser, /^\/v0\/document-texts\//)
      )
    ).toBe('not found')
    // Which texts name it is no part of the version: the page opens without the list.
    expect(
      await open(
        DocumentVersionPage,
        { params: Promise.resolve({ id: version.id }) },
        without(superuser, /\/named-in\/$/)
      )
    ).toBe('shown')
  })
})
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}

describe('a first signup through a provider', () => {
  test.prop([answered])('is finished on its own page, which every page behind a login sends to', async (w) => {
    const served = backend(w, 'finishing signup', 'everything') as unknown as typeof fetch
    expect(await open(CompleteSignupPage, {}, served)).toBe('shown')
    expect(document.body.textContent).toContain(w.me.email)
    if (hasProvider) {
      navigation.redirect.mockClear()
      expect(await open(DevicePage, { searchParams: Promise.resolve({}) }, served)).toBe('redirected')
      expect(navigation.redirect).toHaveBeenCalledWith('/auth/complete-signup')
    }
    // With no signup pending there is nothing to finish.
    expect(await open(CompleteSignupPage, {}, backend(w, 'anonymous', 'everything') as unknown as typeof fetch)).toBe(
      'redirected'
    )
  })
})
{%- endif %}

{%- if cookiecutter.invitations != "excluded" %}
describe('signing up through an invitation for one address', () => {
  test.prop([fc.emailAddress(), fc.option(fc.constant('Sam'), { nil: null })])(
    'shows that address, wherever the signup is finished',
    async (email, invited_by) => {
      for (const [Page, visitor] of [
        [SignupPage, 'anonymous'],
{%- if cookiecutter.social_login != "excluded" %}
        [CompleteSignupPage, 'finishing signup'],
{%- endif %}
      ] as const) {
        const served = backend(FULL_WORLD, visitor, 'everything') as unknown as typeof fetch
        const answer = async (input: RequestInfo | URL) =>
          new URL(input instanceof Request ? input.url : input).pathname.endsWith('/carried/')
            ? Response.json({ carried: true, email, invited_by })
            : served(input)
        expect(await open(Page, {}, answer as typeof fetch)).toBe('shown')
        // In the signup's own field, and in the finishing page's sentence.
        const field = document.querySelector<HTMLInputElement>('input[name="email"]')
        expect(field ? field.value : document.body.textContent).toContain(email)
      }
    }
  )
})
{%- endif %}

describe('the listings', () => {
  // Each read failing on its own, which a page shows as none rather than as a crash.
  test.prop([answered, fc.boolean()])(
    'show what their reads return, and nothing when a read fails',
    async (w, failing) => {
      project.applications = true
      const down = failing
        ? /oauth-applications\/$|\/v0\/settings\/|\/v0\/features\/|notifications\/(endpoints|kinds)\/$/
        : null
      if (hasProvider) {
        expect(await open(ApplicationsPage, { searchParams: Promise.resolve({}) }, without(staff(w), down))).toBe(
          'shown'
        )
        for (const application of failing ? [] : w.applications)
          expect(screen.getAllByText(application.name).length).toBeGreaterThan(0)
      }
      expect(await open(SettingsPage, {}, without(staff(w), down))).toBe('shown')
      for (const page of webhookPages) expect(await open(page, {}, without(staff(w), down))).toBe('shown')
    }
  )
})
{%- if cookiecutter.social_login != "excluded" %}

describe('a failed provider sign-in', () => {
  const TITLES: Record<string, string> = { cancelled: 'Sign-in canceled', logins_closed: 'Signing in is restricted' }
  test.prop([
    fc.constantFrom(undefined, 'cancelled', 'logins_closed', 'unknown'),
    fc.constantFrom(undefined, 'connect', 'login'),
  ])('says what went wrong, and leads back to where it started', async (error, errorProcess) => {
    expect(
      await open(
        ProviderErrorPage,
        { searchParams: Promise.resolve({ error, error_process: errorProcess }) },
        staff(fc.sample(answered, 1)[0])
      )
    ).toBe('shown')
    expect(screen.getByText(TITLES[error ?? ''] ?? 'Something went wrong')).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toBe(
      errorProcess === 'connect' ? '/profile/connections' : '/auth/login'
    )
  })
})
{%- endif %}

describe.runIf(hasProvider)('the consent question', () => {
  for (const known of [true, false])
    test.prop([answered, fc.boolean(), fc.subarray(['users:view:user', 'users:manage:user', 'openid'])])(
      `asks about an application the server knows, whatever the address claims: ${known ? 'known' : 'unknown'}`,
      async (w, signedIn, scopes) => {
        // A field named twice in the address counts once, by its first value.
        const asked = {
          application_name: 'Your Bank',
          client_id: ['CID', 'OTHER'],
          scope: scopes.join(' '),
          state: 'the-state',
        }
        const served = without(
          backend(w, signedIn ? 'member' : 'anonymous', 'everything') as unknown as typeof fetch,
          known ? null : /consent-applications/
        )
        const outcome = await open(OAuthAuthorizePage, { searchParams: Promise.resolve(asked) }, served)
        expect(outcome === 'shown').toBe(signedIn && known)
        expect(screen.queryByText(/Your Bank/)).toBeNull()
        if (outcome === 'shown') expect(screen.queryAllByRole('listitem')).toHaveLength(scopes.length)
      }
    )
})

describe('the proof page', () => {
  // The ways to prove read answering or failing, each with a cookie and without.
  for (const reads of [true, false])
{%- if cookiecutter.social_login == "excluded" %}
    test.prop([fc.boolean()])(
      `asks for proof, cookie or none: ${reads ? 'ways read' : 'ways unread'}`,
      async (cookie) => {
        const served = without(
          backend(fc.sample(answered, 1)[0], 'member', 'everything') as unknown as typeof fetch,
          reads ? null : /reauthentication\/$/
        )
        expect(await open(ProvePage, { searchParams: Promise.resolve({ next: '/profile' }) }, served, cookie)).toBe(
          'shown'
        )
      }
    )
{%- else %}
    test.prop([fc.boolean(), fc.constantFrom(undefined, '1')])(
      `asks for proof, cookie or none, and goes back once proved: ${reads ? 'ways read' : 'ways unread'}`,
      async (cookie, proved) => {
        const served = without(
          backend(fc.sample(answered, 1)[0], 'member', 'everything') as unknown as typeof fetch,
          reads ? null : /reauthentication\/$/
        )
        expect(
          await open(ProvePage, { searchParams: Promise.resolve({ next: '/profile', proved }) }, served, cookie)
        ).toBe(proved ? 'redirected' : 'shown')
      }
    )
{%- endif %}
})

describe('the two-factor tab', () => {
  test.prop([answered])(
    'sets up an authenticator, asks for proof first, or says why it cannot, as the backend answers',
    async (w) => {
      expect(await open(ProfileTwoFactorPage, {}, backend(w, 'member', 'everything') as unknown as typeof fetch)).toBe(
        'shown'
      )
      if (w.totp === 'refused') expect(screen.getByText('Verify your address first.')).toBeTruthy()
    }
  )
})

describe('what the two-factor tab says of a requirement', () => {
  // Each case every run: unread, none, required now with one, turned away without one, and required from a day.
  const CASES = [
    null,
    { required: false, required_from: null, reason: null, has: false },
    { required: true, required_from: null, reason: 'policy', has: true },
    { required: true, required_from: null, reason: 'setting', has: false },
    { required: true, required_from: '2027-01-15', reason: 'policy', has: false },
    { required: true, required_from: '2027-01-15', reason: 'setting', has: true },
  ] as const
  test.prop([answered])('says when it is required and why, and asks whoever it turns away to set one up', async (w) => {
    for (const factor of CASES) {
      const me = factor ? { ...w.me, second_factor: factor } : w.me
      const served = without(
        backend({ ...w, me } as World, 'member', 'everything') as unknown as typeof fetch,
        factor ? null : /\/users\/me\/$/
      )
      expect(await open(ProfileTwoFactorPage, {}, served)).toBe('shown')
      const status = screen.queryByRole('status')
      expect(status !== null).toBe(Boolean(factor?.required))
      if (factor?.required_from) expect(status?.textContent).toContain('January 15, 2027')
      const gated = factor?.required === true && !factor.has && factor.required_from === null
      expect(screen.queryByText('Set up an authenticator app or a passkey to keep using the site.') !== null).toBe(
        gated
      )
    }
  })

  test.prop([answered])('is no page at all while MFA is off', async (w) => {
    project.mfa = false
    expect(await open(ProfileTwoFactorPage, {}, backend(w, 'member', 'everything') as unknown as typeof fetch)).toBe(
      'not found'
    )
    project.mfa = true
  })
})

describe('the account details page', () => {
  test.prop([answered, fc.boolean()])(
    'offers deleting the account only once told what deleting does',
    async (w, told) => {
      const served = without(
        backend(w, 'member', 'everything') as unknown as typeof fetch,
        told ? null : /\/deletion\/$/
      )
      expect(await open(ProfileDetailsPage, {}, served)).toBe('shown')
      expect(screen.queryByRole('heading', { name: 'Delete account' }) !== null).toBe(told)
    }
  )
})

describe("this person's activity log", () => {
  // The log read answering and failing, each in every run.
  for (const [failing, label] of [
    [null, 'read'],
    [/\/history\/(counts\/)?$/, 'unread'],
  ] as const)
    test.prop([answered])(`lists everything that happened, a day at a time: ${label}`, async (w) => {
      const served = without(backend(w, 'member', 'everything') as unknown as typeof fetch, failing)
      expect(await open(ActivityPage, { searchParams: Promise.resolve({}) }, served)).toBe('shown')
      const listed = failing ? [] : w.history
      expect(screen.queryAllByRole('listitem').filter((row) => row.querySelector('time'))).toHaveLength(listed.length)
      expect(screen.queryByText('Nothing to show yet.') === null).toBe(listed.length > 0)
    })

  test.prop([answered])('says whether nothing happened, or nothing of the type asked for', async (w) => {
    const served = backend({ ...w, history: [] }, 'member', 'everything') as unknown as typeof fetch
    for (const [asked, said] of [
      [{}, 'Nothing to show yet.'],
      [{ part: 'email' }, 'Nothing matches these filters.'],
    ] as const) {
      expect(await open(ActivityPage, { searchParams: Promise.resolve(asked) }, served)).toBe('shown')
      expect(screen.getByText(said)).toBeTruthy()
    }
  })
})

describe("this person's notifications", () => {
  test.prop([answered, fc.boolean(), fc.boolean()], { numRuns: 20 })(
    'open whatever the address asks for and the API answers, the inbox and what they are told apart',
    async (w, unread, answering) => {
      const served = without(
        backend(w, 'member', 'everything') as unknown as typeof fetch,
        answering ? null : /\/notifications\/(inbox|kinds)\/(counts\/)?$/
      )
      const asked = unread ? { unread: 'true' } : {}
      expect(await open(NotificationsPage, { searchParams: Promise.resolve(asked) }, served)).toBe('shown')
      expect(screen.queryAllByRole('listitem').filter((row) => row.querySelector('time'))).toHaveLength(
        answering ? w.inbox.length : 0
      )
      const chips = within(screen.getByRole('group', { name: 'Show' })).getAllByRole('button')
      // All, the unread, and the one thing they are about here.
      expect(chips).toHaveLength(2 + Number(answering && w.inbox.length > 0))
      expect(await open(NotificationSettingsPage, {}, served)).toBe('shown')
      expect(screen.getByText('Nothing to choose: every notice here always reaches you.')).toBeTruthy()
    }
  )
})

describe('the deletion scheduled page', () => {
  const on = fc.option(
    fc.oneof(
      fc
        .date({ min: new Date('2026-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
        .map((date) => date.toISOString()),
      fc.string({ maxLength: 8 })
    ),
    { nil: undefined }
  )
  test.prop([answered, on])(
    'names the day only when it was given one it can read, and always the way back',
    async (w, when) => {
      const served = backend(w, 'anonymous', 'everything') as unknown as typeof fetch
      expect(await open(DeletionScheduledPage, { searchParams: Promise.resolve({ on: when }) }, served, false)).toBe(
        'shown'
      )
      expect(screen.queryByText(/^It will be deleted on/) !== null).toBe(!Number.isNaN(new Date(when ?? '').getTime()))
      expect(screen.getByRole('link', { name: 'Sign in to keep my account' }).getAttribute('href')).toBe('/auth/login')
    }
  )
})

describe('the second-factor page', () => {
  // Owing a factor shows the challenge; signed in goes on, and signed out has nothing to answer.
  for (const visitor of ['owing a factor', 'member', 'anonymous'] as const)
    test.prop([answered, fc.constantFrom(undefined, '/profile')])(
      `asks for the factor only of a login that owes one: ${visitor}`,
      async (w, next) => {
        const served = backend(w, visitor, 'everything') as unknown as typeof fetch
        expect(await open(TwoFactorPage, { searchParams: Promise.resolve({ next }) }, served)).toBe(
          visitor === 'owing a factor' ? 'shown' : 'redirected'
        )
      }
    )
})
{%- if cookiecutter.social_login != "excluded" %}

// Session answers allauth gives a signed-out visitor: with flows, or with none at all.
const SESSIONS = {
  'signed in': [
    200,
    {
      status: 200,
      data: { user: { id: '1', email: 'a@b.test', display: 'a' }, methods: [] },
      meta: { is_authenticated: true },
    },
  ],
  'finishing signup': [
    401,
    { status: 401, data: { flows: [{ id: 'provider_signup', is_pending: true }] }, meta: { is_authenticated: false } },
  ],
  'owing a factor': [
    401,
    {
      status: 401,
      data: { flows: [{ id: 'mfa_authenticate', is_pending: true, types: ['totp'] }] },
      meta: { is_authenticated: false },
    },
  ],
  'signed out': [401, { status: 401, data: { flows: [{ id: 'login' }] }, meta: { is_authenticated: false } }],
  gone: [410, { status: 410, meta: { is_authenticated: false } }],
} as const

describe('the provider callback', () => {
  async function landed(session: keyof typeof SESSIONS, error: unknown, errorProcess: unknown) {
    navigation.redirect.mockClear()
    const [status, body] = SESSIONS[session]
    const answer = vi.fn(
      async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    )
    const searchParams = Promise.resolve({ error, error_process: errorProcess })
    expect(await open(CallbackCompletePage, { searchParams }, answer as unknown as typeof fetch)).toBe('redirected')
    return navigation.redirect.mock.calls[0][0] as string
  }

  test.prop([fc.constantFrom(...(Object.keys(SESSIONS) as (keyof typeof SESSIONS)[]))])(
    'goes on to whatever the session still owes',
    async (session) => {
      const went = await landed(session, undefined, undefined)
      const expected = {
        'finishing signup': '/auth/complete-signup',
        'signed in': '/',
        'signed out': '/auth/login',
        gone: '/auth/login',
      } as Record<string, string>
      if (session === 'owing a factor') expect(went).toMatch(/^\/auth\/two-factor\?next=/)
      else expect(went).toBe(expected[session])
    }
  )

{%- if cookiecutter.invitations != "excluded" %}
  test.prop([fc.emailAddress(), fc.option(fc.constant('Sam'), { nil: null })])(
    "goes where an invited address's code is typed while one is awaited",
    async (email, invited_by) => {
      navigation.redirect.mockClear()
      const answer = async (input: RequestInfo | URL) => {
        const waits = new URL(input instanceof Request ? input.url : input).pathname.endsWith('/email/verify')
        const [status, body] = waits ? [200, { status: 200, data: { email, invited_by } }] : SESSIONS['signed out']
        return Response.json(body, { status })
      }
      const searchParams = Promise.resolve({})
      expect(await open(CallbackCompletePage, { searchParams }, answer as typeof fetch)).toBe('redirected')
      expect(navigation.redirect.mock.calls[0][0]).toBe('/auth/verify-email-required')
      for (const Page of [VerifyEmailRequiredPage, SignupEmailSentPage]) {
        expect(await open(Page, {}, answer as typeof fetch)).toBe('shown')
        expect(document.body.textContent).toContain(`We mailed a code to ${email}.`)
      }
    }
  )

{%- endif %}
  // One value, or the field repeated in the address, which Next hands over as a list.
  const repeated = (value: fc.Arbitrary<string>) => fc.oneof(value, fc.array(value, { minLength: 1, maxLength: 2 }))
  test.prop([
    fc.constantFrom('signed out' as const, 'gone' as const),
    repeated(fc.constantFrom('cancelled', 'unknown')),
    fc.constantFrom(undefined, 'connect', ['connect', 'login']),
  ])(
    'sends somebody signed out to say what went wrong, keeping whether it was a connect',
    async (session, error, errorProcess) => {
      const went = await landed(session, error, errorProcess)
      const first = Array.isArray(error) ? error[0] : error
      expect(went).toBe(
        `/auth/provider-error?${new URLSearchParams({ error: first, ...(errorProcess ? { error_process: 'connect' } : {}) })}`
      )
    }
  )
})
{%- endif %}

describe('the announcements', () => {
  const SPOKEN_ENGLISH = { ...FULL_WORLD, me: { ...FULL_WORLD.me, language: 'en' as const } }
  // The backend drawn, with this one announcement behind every address of one.
  const holding = (served: typeof fetch, notice: object, reach: object | null) =>
    (async (input: RequestInfo | URL) => {
      const { pathname } = new URL(input instanceof Request ? input.url : String(input))
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ETag: '"3"' } })
      if (/^\/v0\/one-off-notices\/reach\/$/.test(pathname)) return reach ? json(reach) : json({}, 503)
      return /^\/v0\/one-off-notices\/[^/]+\/$/.test(pathname) ? json(notice) : served(input)
    }) as typeof fetch
  const one = (asked: object = {}) => ({
    params: Promise.resolve({ id: ONE_OFF_DRAFT.id }),
    searchParams: Promise.resolve(asked),
  })

  test.prop([answered])('are listed for staff, and written only by whoever may send', async (w) => {
    const reader = backend({ ...w, me: { ...w.me, permissions: [] } }, 'staff', 'everything') as unknown as typeof fetch
    const listing = { searchParams: Promise.resolve({}) }
    expect(await open(AnnouncementsPage, listing, staff(w))).toBe('shown')
    expect(screen.getByRole('link', { name: ONE_OFF_SENT.title }).getAttribute('href')).toBe(
      `/announcements/${ONE_OFF_SENT.id}`
    )
    expect(screen.getByRole('link', { name: 'New announcement' })).toBeTruthy()
    expect(await open(AnnouncementsPage, listing, reader)).toBe('shown')
    expect(screen.queryByRole('link', { name: 'New announcement' })).toBeNull()
    expect(await open(AnnouncementsPage, listing, without(staff(w), /one-off-notices/))).toBe('shown')
    expect(screen.getByText('No announcements yet.')).toBeTruthy()
    expect(await open(PeoplePage, listing, staff(w))).toBe('shown')
    expect(screen.getByRole('link', { name: 'Send an announcement to these people' })).toBeTruthy()
    expect(await open(PeoplePage, listing, reader)).toBe('shown')
    expect(screen.queryByRole('link', { name: 'Send an announcement to these people' })).toBeNull()

    expect(await open(NewAnnouncementPage, listing, reader)).toBe('not found')
    expect(await open(NewAnnouncementPage, listing, staff(w))).toBe('shown')
    expect(screen.getByRole('status').textContent).toMatch(/right now\.$/)
    expect(await open(NewAnnouncementPage, listing, without(staff(w), /reach/))).toBe('shown')
    expect(screen.getByRole('status').textContent).toBe('Could not count who gets it. Load the page again.')
  })

  test.prop([answered, fc.nat(9)])(
    'finish a draft for the people its address holds, warning when whom it was for is gone',
    async (w, people) => {
      const reach = { people, channels: ['inbox', 'email', 'push'] }
      const drafts = (audience?: object) => holding(staff(w), { ...ONE_OFF_DRAFT, audience }, reach)
      navigation.redirect.mockClear()
      await open(AnnouncementPage, one(), drafts({ is_staff: ['true'] })).catch(() => null)
      expect(navigation.redirect).toHaveBeenLastCalledWith(
        `/announcements/${ONE_OFF_DRAFT.id}?is_staff=true&filtered=1`
      )
      await open(AnnouncementPage, one(), drafts()).catch(() => null)
      expect(navigation.redirect).toHaveBeenLastCalledWith(`/announcements/${ONE_OFF_DRAFT.id}?filtered=1`)

      const filtered = { is_staff: 'true', filtered: '1' }
      expect(await open(AnnouncementPage, one(filtered), drafts({ is_staff: ['true'] }))).toBe('shown')
      expect(screen.queryByRole('alert')).toBeNull()
      expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(people === 0)
      expect(await open(AnnouncementPage, one(filtered), drafts({ is_staff: ['gone'] }))).toBe('shown')
      expect(screen.getByRole('alert')).toBeTruthy()
      expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true)
      const uncounted = holding(staff(w), ONE_OFF_DRAFT, null)
      expect(await open(AnnouncementPage, one(filtered), uncounted)).toBe('shown')
    }
  )

  const AUDIENCES: [Record<string, string[]> | undefined, string][] = [
    [undefined, 'Everyone'],
    [{ search: ['ada'], is_staff: ['true'] }, 'Search: ada; Staff: Staff'],
    [{ labels: ['press', 'gone'], labels_match: ['all'] }, 'Labels: Press and gone'],
    [{ labels: ['press', 'gone'] }, 'Labels: Press, gone'],
    [{ labelled: ['true'] }, 'Labels: With any label'],
    [{ labelled: ['false'] }, 'Labels: Without a label'],
  ]
  test.prop([answered, fc.constantFrom('forced', 'marketing', 'neither')], {
    examples: [
      [SPOKEN_ENGLISH, 'forced'],
      [SPOKEN_ENGLISH, 'marketing'],
      [SPOKEN_ENGLISH, 'neither'],
    ],
  })('say of one sent to whom, where and by whom, for reading only', async (w, marked) => {
    const labels = [{ id: 'l1', slug: 'press', name: 'Press', created_at: '', updated_at: '' }] as World['labels']
    const served = staff({ ...w, labels })
    for (const [audience, said] of AUDIENCES) {
      const sent = { ...ONE_OFF_SENT, audience, forced: marked === 'forced', marketing: marked === 'marketing' }
      expect(await open(AnnouncementPage, one(), holding(served, sent, null))).toBe('shown')
      expect(screen.getByText(said)).toBeTruthy()
      expect(screen.getByText('Ada')).toBeTruthy()
      expect(screen.queryByText('People who turned these off') !== null).toBe(marked !== 'neither')
      expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
    }
    const reader = backend({ ...w, me: { ...w.me, permissions: [] } }, 'staff', 'everything') as unknown as typeof fetch
    expect(await open(AnnouncementPage, one(), holding(reader, ONE_OFF_DRAFT, null))).toBe('shown')
    expect(screen.queryByText('Sent by')).toBeNull()
    const outsider = backend(
      { ...w, me: { ...w.me, permissions: [] } },
      'member',
      'everything'
    ) as unknown as typeof fetch
    expect(await open(AnnouncementPage, one(), holding(outsider, ONE_OFF_SENT, null))).toBe('not found')
  })
})

describe('the email domain lists', () => {
  const OURS = {
    id: '00000000-0000-1000-8000-000000000001',
    name: 'Ours',
    effect: 'refuse' as const,
    url: '',
    text: 'a.test',
    domain_count: 1,
    fetched_at: null,
    problem: '',
    created_at: '2026-01-02T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
  }
  const LINKED = { ...OURS, id: 'd2', name: 'Theirs', url: 'https://lists.example.test/all.txt' }
  const READ = {
    ...LINKED,
    id: 'd3',
    effect: 'allow' as const,
    fetched_at: OURS.created_at,
    problem: 'It answered 404.',
  }

  test.prop([answered, fc.boolean(), fc.boolean()])(
    'say when nobody is refused, and are changed by whoever changes the site settings alone',
    async (w, some, refusing) => {
      const siteSettings = {
        ...w.siteSettings,
        refuse_temporary_emails: refusing,
        fixed: { ...w.siteSettings.fixed, refuse_temporary_emails: null },
      }
      const world = { ...w, siteSettings, emailDomainLists: some ? [OURS, LINKED, READ] : [] } as World
      const reader = backend(
        { ...world, me: { ...w.me, permissions: [] } },
        'staff',
        'everything'
      ) as unknown as typeof fetch
      const listing = { searchParams: Promise.resolve({}) }
      const one = { params: Promise.resolve({ id: OURS.id }) }

      expect(await open(EmailDomainsPage, listing, staff(world))).toBe('shown')
      expect(screen.queryByRole('link', { name: 'Ours' }) !== null).toBe(some)
      expect(screen.queryByText('It answered 404.') !== null).toBe(some)
      expect(screen.queryByText(/^Temporary addresses are let in at the moment/) !== null).toBe(!refusing)
      expect(screen.queryByText(/no list names a domain to refuse yet/) !== null).toBe(refusing && !some)
      expect(await open(EmailDomainsPage, listing, reader)).toBe('shown')
      expect(screen.queryByRole('link', { name: 'Ours' })).toBeNull()
      const failing = without(staff(world), /\/v0\/(email-domain-lists|site-settings)\/$/)
      expect(await open(EmailDomainsPage, listing, failing)).toBe('shown')
      expect(screen.getByText('No lists yet.')).toBeTruthy()

      expect(await open(NewEmailDomainListPage, {}, staff(world))).toBe('shown')
      expect(await open(NewEmailDomainListPage, {}, reader)).toBe('not found')
      expect(await open(EmailDomainListPage, one, staff(world))).toBe('shown')
      expect(await open(EmailDomainListPage, one, reader)).toBe('not found')
    }
  )
})

describe('the labels', () => {
  const LABELLING = {
    label: 'l1',
    slug: 'partner',
    name: 'Partner',
    reason: 'Resells us.',
    created_at: '2026-01-02T00:00:00Z',
  }
  const LABELLED_BY_CODE = { ...LABELLING, label: 'l2', name: 'Test', reason: '', added_by: null }
  test.prop([answered, fc.boolean()])(
    'are listed with why, each leading to its people, and changed by whoever manages accounts alone',
    async (w, some) => {
      const made = {
        id: '00000000-0000-1000-8000-000000000001',
        slug: 'press',
        name: 'Press',
        created_at: '',
        updated_at: '',
      }
      const labels = (some ? [{ ...made, reason: 'Writes about us.' }] : []) as World['labels']
      const world = { ...w, labels }
      const reader = backend(
        { ...world, me: { ...w.me, permissions: [] } },
        'staff',
        'everything'
      ) as unknown as typeof fetch
      const listing = { searchParams: Promise.resolve({}) }
      const one = { params: Promise.resolve({ id: made.id }) }

      expect(await open(LabelsPage, listing, staff(world))).toBe('shown')
      expect(screen.queryByText('Writes about us.') !== null).toBe(some)
      expect(screen.queryByRole('link', { name: 'Press' }) !== null).toBe(some)
      expect(screen.getByRole('link', { name: 'New label' })).toBeTruthy()
      expect(await open(LabelsPage, listing, reader)).toBe('shown')
      expect(screen.queryByRole('link', { name: 'Press' })).toBeNull()
      expect(screen.queryByRole('link', { name: 'See people' })?.getAttribute('href') ?? null).toBe(
        some ? '/people?labels=press' : null
      )
      expect(await open(LabelsPage, listing, without(staff(world), /\/v0\/labels\/$/))).toBe('shown')
      expect(screen.getByText('No labels yet.')).toBeTruthy()

      expect(await open(NewLabelPage, {}, staff(world))).toBe('shown')
      expect(await open(NewLabelPage, {}, reader)).toBe('not found')
      expect(await open(LabelPage, one, staff(world))).toBe('shown')
      expect(await open(LabelPage, one, reader)).toBe('not found')

      // The people list offers them as a filter only where there are any, and shows who has which.
      const labelled = {
        ...(w.people[0] ?? w.me),
        labellings: [{ ...LABELLING, added_by: 'ada@x.test' }, LABELLED_BY_CODE],
      }
      const people = { ...world, people: [labelled] } as World
      expect(await open(PeoplePage, listing, staff(people))).toBe('shown')
      fireEvent.click(screen.getByRole('button', { name: 'More filters' }))
      expect(screen.queryByRole('button', { name: 'Labels Everyone' }) !== null).toBe(some)
      expect(screen.getByText('Partner')).toBeTruthy()
      expect(await open(PeoplePage, listing, without(staff(people), /\/v0\/labels\/$/))).toBe('shown')
      const person = { params: Promise.resolve({ id: labelled.id }) }
      expect(await open(PersonPage, person, staff(people))).toBe('shown')
      expect(screen.getByText(/^Added by ada@x\.test on /)).toBeTruthy()
      expect(screen.getByText(/^Added on /)).toBeTruthy()
      expect(screen.getByText('Resells us.')).toBeTruthy()
      expect(await open(PersonPage, person, without(staff(people), /\/v0\/labels\/$/))).toBe('shown')
      expect(
        await open(PersonPage, person, staff({ ...people, people: [{ ...labelled, labellings: [] }] } as World))
      ).toBe('shown')
      expect(screen.queryByText('Resells us.')).toBeNull()
    }
  )
})

describe('the admin', () => {
  test.prop([answered, fc.subarray(['users:manage:user', 'users:grant:rights'], { minLength: 1 })])(
    'lists every group by what it gives, saying so of one that gives nothing, and opens one',
    async (w, given) => {
      const row = (id: number, name: string, permissions?: string[]) => ({
        id: `00000000-0000-1000-8000-00000000000${id}`,
        name,
        permissions,
        created_at: '2020-01-01T00:00:00.000Z',
        updated_at: '2020-01-01T00:00:00.000Z',
      })
      // users.view_user is one the backend here declares, worded as its own name; the rest it declares not.
      const gives = [...given, 'users.view_user']
      const groups = [row(1, 'giver', gives), row(2, 'empty', []), row(3, 'unsaid')] as World['groups']
      expect(await open(GroupsPage, { searchParams: Promise.resolve({}) }, staff({ ...w, groups }))).toBe('shown')
      expect(screen.getByText(gives.join(' · '))).toBeTruthy()
      expect(screen.getAllByText('Gives nothing')).toHaveLength(2)
      // With the groups unread, an empty list rather than a crash.
      const unread = without(staff({ ...w, groups }), /\/v0\/groups\/$/)
      expect(await open(GroupsPage, { searchParams: Promise.resolve({}) }, unread)).toBe('shown')
      expect(screen.queryByText('Gives nothing')).toBeNull()
      // The backend here answers any one group with the first it holds, so each is opened on its own.
      for (const failing of [null, /users\/permissions/]) {
        const one = without(staff({ ...w, groups: [groups[0]] }), failing)
        expect(await open(GroupPage, { params: Promise.resolve({ id: groups[0].id }) }, one)).toBe('shown')
        expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
      }
      // Staff who may not grant read a group, and are offered no new one.
      for (const group of groups) {
        const one = backend({ ...w, groups: [group] }, 'staff', 'everything') as unknown as typeof fetch
        expect(await open(GroupPage, { params: Promise.resolve({ id: group.id }) }, one)).toBe('shown')
        expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
      }
      const reader = backend(w, 'staff', 'everything') as unknown as typeof fetch
      expect(await open(NewGroupPage, {}, reader)).toBe('not found')
      expect(await open(NewGroupPage, {}, staff(w))).toBe('shown')
      // With what there is to give unread: a group of nothing, still.
      expect(await open(NewGroupPage, {}, without(staff(w), /users\/permissions/))).toBe('shown')
{%- if cookiecutter.legal_documents != "excluded" %}
      // A person who agreed to a document, and one who had none to agree to.
      const agreed = {
        document: 'terms-of-service',
        label: '1',
        language: 'en' as const,
        accepted_at: '2026-01-02T00:00:00Z',
      }
      for (const acceptances of [[agreed], []]) {
        const person = { ...w.me, id: '00000000-0000-1000-8000-000000000009', acceptances }
        expect(
          await open(PersonPage, { params: Promise.resolve({ id: person.id }) }, staff({ ...w, people: [person] }))
        ).toBe('shown')
        expect(screen.queryAllByText('None')).toHaveLength(acceptances.length ? 0 : 1)
      }
{%- endif %}
      expect(await open(SiteSettingsPage, {}, staff(w))).toBe('shown')
      expect(screen.getByRole('radio', { name: 'Superusers only' })).toBeTruthy()
    }
  )

  test.prop([answered])('lists every scheduled task to staff, and is not found by anybody else', async (w) => {
    expect(await open(ScheduledTasksPage, {}, staff(w))).toBe('shown')
    for (const task of w.scheduledTasks) {
      // Its title where it has one, else its name; what it does waits behind a click.
      expect(screen.getAllByText(task.title ?? task.name).length).toBeGreaterThan(0)
    }
    expect(screen.queryByText('Nothing is scheduled.') !== null).toBe(w.scheduledTasks.length === 0)
    // A page with no results in it reads as nothing scheduled; the route sweep reaches this only by luck.
    const empty = backend(w, 'superuser', 'no collections') as unknown as typeof fetch
    expect(await open(ScheduledTasksPage, {}, empty)).toBe('shown')
    expect(screen.getByText('Nothing is scheduled.')).toBeTruthy()
    const member = backend(w, 'member', 'everything') as unknown as typeof fetch
    expect(await open(ScheduledTasksPage, {}, member)).toBe('not found')
  })

  test.prop([answered])('shows one scheduled task to staff, whatever it has and whatever cannot be read', async (w) => {
    const [first] = w.scheduledTasks
    const props = { params: Promise.resolve({ name: 'sweep' }) }
    // The backend here answers with the second task while it holds no groups.
    const holdingOne = (more: object) =>
      staff({ ...w, groups: [], scheduledTasks: [first, { ...first, ...more }] as World['scheduledTasks'] })
    for (const paused of [true, false]) {
      const full = { title: 'Sweep', description: 'Sweeps.', last_error: 'No such table.', may: ['reschedule'] }
      const named = holdingOne({ ...full, effective: { ...first.effective, paused } })
      expect(await open(ScheduledTaskPage, props, named)).toBe('shown')
      expect(screen.getByText('No such table.')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Change schedule' })).toBeTruthy()
      expect(screen.queryByText(/ · Paused/) !== null).toBe(paused)
    }
    const bare = without(
      holdingOne({ name: 'sweep', title: null, description: null, last_error: null, may: [] }),
      /\/history\/$/
    )
    expect(await open(ScheduledTaskPage, props, bare)).toBe('shown')
    expect(screen.getByRole('heading', { level: 1, name: 'sweep' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Change schedule' })).toBeNull()
    const reader = backend({ ...w, groups: [] }, 'staff', 'everything') as unknown as typeof fetch
    expect(await open(ScheduledTaskPage, props, reader)).not.toBe('crashed')
  })

{%- if cookiecutter.social_login == "excluded" %}

  test.prop([answered])('is signed in to on its own host, with a password and without signup', async (w) => {
    const page = { searchParams: Promise.resolve({}) }
    expect(
      await open(LoginPage, page, backend(w, 'anonymous', 'everything') as never, false, 'admin.test-project.test')
    ).toBe('shown')
    expect(screen.getByText('Sign in to the admin')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sign up' })).toBeNull()
  })
{%- else %}

  // One property per setting, so both are reached every run.
  for (const passwords of [true, false])
    test.prop([answered])(
      `is signed in to on its own host, without signup, a password admitting superusers at least: passwords ${passwords}`,
      async (w) => {
        project.passwords = passwords
        const page = { searchParams: Promise.resolve({}) }
        expect(
          await open(LoginPage, page, backend(w, 'anonymous', 'everything') as never, false, 'admin.test-project.test')
        ).toBe('shown')
        expect(screen.getByText('Sign in to the admin')).toBeTruthy()
        expect(screen.getByLabelText('Password')).toBeTruthy()
        expect(screen.queryByRole('link', { name: 'Sign up' })).toBeNull()
        expect(screen.queryByText('A password signs in superusers only.') !== null).toBe(!passwords)
        project.passwords = null
      }
    )
{%- endif %}
})
