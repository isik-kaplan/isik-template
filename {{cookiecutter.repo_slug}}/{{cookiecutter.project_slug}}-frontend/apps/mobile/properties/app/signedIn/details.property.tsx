import ProfileDetails from '@/app/(authenticated)/profile/details'
import ProfileMenu from '@/app/(authenticated)/profile/index'
import { PHONE } from '@/lib/phoneOption'

import { forgetNavigation, navigation } from '../../support/navigation'
import { type Drawn, email, held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const LANGUAGES = ['en', 'tr'] as const
const mockSetLanguage = jest.fn()
// Two languages, so there is something to choose between whatever this build speaks.
jest.mock('@/lib/i18n', () => ({
  ...jest.requireActual('@/lib/i18n'),
  SUPPORTED_LANGUAGES: ['en', 'tr'],
  offeredLanguages: () => ['en', 'tr'],
  setLanguage: (language: string) => mockSetLanguage(language),
}))
// What the server switches on, all of it, so each of its pages is among the links.
jest.mock('@/lib/serverSwitches', () => ({
  useServerSwitches: () => ({ selfDeletion: true{% if cookiecutter.oauth_provider != "excluded" %}, applicationsOn: true{% endif %} }),
}))
{%- if cookiecutter.data_export != "excluded" %}
jest.mock('@/lib/useDataExport', () => ({ useDataExportOffered: () => true }))
{%- endif %}

const name = fc.oneof(fc.constant(''), fc.stringMatching(/^[A-Z][a-z]{1,9}$/))
const account = fc.record(
  {
    id: fc.uuid(),
    email,
    username: fc.oneof(fc.constant(null), fc.constant(''), fc.stringMatching(/^[a-z][a-z0-9_]{1,11}$/)),
    first_name: name,
    last_name: name,
    language: fc.constantFrom('', ...LANGUAGES),
  },
  { requiredKeys: ['id', 'email', 'username', 'language'] }
)
const EXAMPLE = { id: 'u1', email: 'jane@example.test', username: null, language: '' as const }
const version = fc.stringMatching(/^"[a-z0-9]{1,8}"$/)

/** The account read, and the save's answer: the account as saved, or a refusal by status. */
function backend(me: Drawn<typeof account>, etag: string, saved: (body: Record<string, unknown>) => Response) {
  return serve((call) =>
    call.method === 'PATCH' ? saved(call.body as Record<string, unknown>) : json(200, me, { ETag: etag })
  )
}

// The phone page only where accounts have numbers.
{%- if cookiecutter.social_login == "excluded" %}
const LINKS = [
  'details',
  'emails',
  ...(PHONE === 'none' ? [] : ['phone']),
  'password',
  'sessions',
  'notification-settings',
  'settings',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  'tokens',
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
  'applications',
  'registered',
  'device',
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
  'data-export',
{%- endif %}
  'delete',
{%- if cookiecutter.billing != "excluded" %}
  'membership',
{%- endif %}
]
{%- else %}
const LINKS = [
  'details',
  'emails',
  ...(PHONE === 'none' ? [] : ['phone']),
  'password',
  'connections',
  'sessions',
  'notification-settings',
  'settings',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  'tokens',
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
  'applications',
  'registered',
  'device',
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
  'data-export',
{%- endif %}
  'delete',
{%- if cookiecutter.billing != "excluded" %}
  'membership',
{%- endif %}
]
{%- endif %}

describe('the account details screen', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'full_with_optional_username'
  })
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_NAME_REQUIREMENT
  })

  it('saves exactly the names still editable, against the version read, and shows what the server kept', async () => {
    await fc.assert(
      fc.asyncProperty(account, version, name, name, async (me, etag, first, kept) => {
        const calls = backend(me, etag, (body) => json(200, { ...me, ...body, last_name: kept }, { ETag: '"next"' }))
        const view = await render(<ProfileDetails />)
        await waitFor(() => expect(screen.getByTestId('profile-details-email').props.children).toBe(me.email))

        await fireEvent.press(screen.getByTestId('profile-details-edit'))
        await fireEvent.changeText(screen.getByTestId('first-name-input'), first)
        await fireEvent.press(screen.getByTestId('profile-details-save'))

        const save = calls.find((call) => call.method === 'PATCH')
        const names = { first_name: first, last_name: me.last_name ?? '' }
        expect(save?.body).toEqual(me.username ? names : { ...names, username: '' })
        expect(save?.headers.get('If-Match')).toBe(etag)
        await waitFor(() =>
          expect(screen.getByTestId('profile-details-last-name').props.children).toBe(kept || 'Not set')
        )
        expect(screen.getByTestId('profile-details-first-name').props.children).toBe(first || 'Not set')
        await view.unmount()
      })
    )
  })

  it('keeps the names as they were once put away, and says why, whatever refuses the save', async () => {
    await fc.assert(
      fc.asyncProperty(account, version, fc.constantFrom(400, 403, 412, 428, 500, 503), async (me, etag, status) => {
        backend(me, etag, () => json(status, {}))
        const view = await render(<ProfileDetails />)
        await waitFor(() => expect(screen.getByTestId('profile-details-email').props.children).toBe(me.email))

        await fireEvent.press(screen.getByTestId('profile-details-edit'))
        await fireEvent.changeText(screen.getByTestId('first-name-input'), 'Changed')
        await fireEvent.press(screen.getByTestId('profile-details-save'))

        await waitFor(() =>
          expect(screen.getByTestId('profile-details-error').props.children).toBe(
            status === 412
              ? 'Your details were changed somewhere else. Here they are now - change them again from here.'
              : 'Could not save your details.'
          )
        )
        await fireEvent.press(screen.getByTestId('profile-details-cancel'))
        expect(screen.getByTestId('profile-details-first-name').props.children).toBe(me.first_name || 'Not set')
        await view.unmount()
      }),
      // Changed elsewhere meanwhile, which about one run in a hundred never draws.
      { examples: [[EXAMPLE, '"v1"', 412]] }
    )
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('offers the photo while photos are on, and saves the names against the version one changed left', async () => {
    await fc.assert(
      fc.asyncProperty(account, fc.boolean(), async (drawn, on) => {
        const me = { ...drawn, photo: on ? '/photo?v=1' : null, photos_on: on }
        const calls = serve((call) =>
          json(200, call.method === 'DELETE' ? { ...me, photo: null } : me, {
            ETag: call.method === 'DELETE' ? '"after"' : '"read"',
          })
        )
        const view = await render(<ProfileDetails />)
        await waitFor(() => expect(screen.getByTestId('profile-details-email').props.children).toBe(me.email))
        expect(screen.queryByTestId('profile-photo') !== null).toBe(on)
        if (on) {
          await fireEvent.press(screen.getByTestId('profile-photo-remove'))
          await waitFor(() => expect(screen.queryByTestId('profile-photo-remove')).toBeNull())
        }
        await fireEvent.press(screen.getByTestId('profile-details-edit'))
        await fireEvent.press(screen.getByTestId('profile-details-save'))
        const save = calls.find((call) => call.method === 'PATCH')
        expect(save?.headers.get('If-Match')).toBe(on ? '"after"' : '"read"')
        await view.unmount()
      }),
      {
        examples: [
          [EXAMPLE, true],
          [EXAMPLE, false],
        ],
      }
    )
  })
{%- endif %}

  it('saves a language chosen whatever the version, and speaks it only once saved', async () => {
    await fc.assert(
      fc.asyncProperty(
        account,
        version,
        fc.constantFrom(...LANGUAGES),
        fc.boolean(),
        async (me, etag, choice, kept) => {
          mockSetLanguage.mockClear()
          const calls = backend(me, etag, (body) => (kept ? json(200, { ...me, ...body }) : json(503, {})))
          const view = await render(<ProfileDetails />)
          await waitFor(() => expect(screen.getByTestId(`language-${choice}`)).toBeTruthy())

          await fireEvent.press(screen.getByTestId(`language-${choice}`))

          const save = calls.find((call) => call.method === 'PATCH')
          expect(save?.body).toEqual({ language: choice })
          expect(save?.headers.get('If-Match')).toBe('*')
          expect(mockSetLanguage.mock.calls).toEqual(kept ? [[choice]] : [])
          await view.unmount()
        }
      )
    )
  })

  it('shows nothing it hears after the screen has gone, whether the read or a save', async () => {
    await fc.assert(
      fc.asyncProperty(account, fc.constantFrom('read', 'save'), async (me, late) => {
        mockSetLanguage.mockClear()
        const answer = held<Response>()
        const calls = serve((call) =>
          late === 'save' && call.method === 'GET' ? json(200, me, { ETag: '"v1"' }) : answer.promise
        )
        const view = await render(<ProfileDetails />)
        if (late === 'save') {
          await waitFor(() => expect(screen.getByTestId('language-tr')).toBeTruthy())
          // Not awaited: the save stays out until the screen has gone.
          fireEvent.press(screen.getByTestId('language-tr'))
          await waitFor(() => expect(calls.some((call) => call.method === 'PATCH')).toBe(true))
        }
        await view.unmount()
        answer.release(json(200, { ...me, language: 'tr' }))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('profile-details-email')).toBeNull()
        expect(mockSetLanguage).not.toHaveBeenCalled()
      })
    )
  })
})

describe('the profile menu', () => {
  // Every switchable page on, whatever the build's defaults, so each is among the links.
  beforeAll(() => {
    process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED = 'true'
  })
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED
  })
{%- if cookiecutter.billing != "excluded" %}
  // Billing on, whatever the build's default, so membership is among the links.
  beforeAll(() => {
    process.env.EXPO_PUBLIC_BILLING_ENABLED = 'true'
  })
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_BILLING_ENABLED
  })
{% endif %}
  it('opens exactly the page of each link pressed, in the order pressed', async () => {
    await fc.assert(
      fc.asyncProperty(fc.shuffledSubarray(LINKS, { minLength: 1 }), async (pages) => {
        forgetNavigation()
        const view = await render(<ProfileMenu />)
        for (const page of pages) await fireEvent.press(screen.getByTestId(`profile-${page}-link`))
        expect(navigation.push.mock.calls).toEqual(pages.map((page) => [`/profile/${page}`]))
        await view.unmount()
      })
    )
  })
})
