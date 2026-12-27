import PersonPage from '@/app/admin/people/[id]/page'

{% if cookiecutter.profile_photo != "excluded" %}import { ResolvingImage } from '../../../../support/resolvingImage'
{% endif %}import { render, screen{% if cookiecutter.profile_photo != "excluded" %}, waitFor{% endif %} } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({
  DOMAIN: 'example.test',
  LEGAL_DOCUMENTS: { ENABLED: true },
  MFA: { ENABLED: true },
{%- if cookiecutter.phone != "excluded" %}
  ACCOUNTS: { PHONE: { ENABLED: true } },
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  IMPERSONATION: { ENABLED: true },
{%- endif %}
}))
vi.mock('@/config/public', () => ({ CONFIG }))

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
{%- if cookiecutter.impersonation != "excluded" or cookiecutter.legal_documents != "excluded" %}
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
vi.mock('@/components/app-admin/ImpersonateButton', () => ({
  ImpersonateButton: ({ person, appHref }: { person: { id: string; name: string }; appHref: string }) => (
    <button type="button">{`sign in as ${person.name} (${person.id}) into ${appHref}`}</button>
  ),
}))
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('@/lib/photoUrl', () => ({
  photoUrl: async (photo?: string) => photo && `http://api.example.test${photo}`,
}))
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('@/components/app-admin/RemovePersonPhotoButton', () => ({
  RemovePersonPhotoButton: ({ person, etag }: { person: { id: string; name: string }; etag: string }) => (
    <button type="button">{`remove photo of ${person.name} (${person.id}) at ${etag}`}</button>
  ),
}))
{%- endif %}
vi.mock('@/components/app-admin/TryEmailAgainButton', () => ({
  TryEmailAgainButton: ({ person }: { person: string }) => <button type="button">{`write again to ${person}`}</button>,
}))
vi.mock('@/components/app-admin/ResetSecondFactorButton', () => ({
  ResetSecondFactorButton: ({ person }: { person: { id: string; name: string } }) => (
    <button type="button">{`reset 2FA of ${person.name} (${person.id})`}</button>
  ),
}))
vi.mock('@/components/app-admin/DeleteAccountButton', () => ({
  DeleteAccountButton: ({ person, mode }: { person: { id: string; name: string }; mode: string }) => (
    <button type="button">{`delete ${person.name} (${person.id}): ${mode}`}</button>
  ),
}))
{%- if cookiecutter.data_export != "excluded" %}
vi.mock('@/components/app-admin/ExportDataButton', () => ({
  ExportDataButton: ({ person }: { person: { id: string; name: string } }) => (
    <button type="button">{`export ${person.name} (${person.id})`}</button>
  ),
}))
{%- endif %}
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-people/ManageUserForm', () => ({
  ManageUserForm: ({
    user,
    permissions,
    groups,
    mayLabel,
  }: {
    user: { username: string }
    permissions: unknown
    groups: unknown
    mayLabel: boolean
  }) => (
    <p>
      manage {user.username} with {JSON.stringify(permissions)} in {JSON.stringify(groups)}
      {mayLabel && ' and label them'}
    </p>
  ),
}))
vi.mock('@/components/app-admin/PersonFeatures', () => ({
  PersonFeatures: (props: { holder: string; grants: unknown[]; declared: unknown[]; mayGrant: boolean }) => (
    <p>features {JSON.stringify(props)}</p>
  ),
}))
vi.mock('@/components/app-admin/PersonSettings', () => ({
  PersonSettings: (props: { holder: string; settings: unknown[]; mayForce: boolean }) => (
    <p>settings {JSON.stringify(props)}</p>
  ),
}))
const me = vi.fn()
const user = vi.fn()
const permissions = vi.fn()
const groups = vi.fn()
const labels = vi.fn()
const featureGrants = vi.fn()
const declaredFeatures = vi.fn()
const featureSettings = vi.fn()
const secondFactorOf = vi.fn()
const accountDeletion = vi.fn()
{%- if cookiecutter.data_export != "excluded" %}
const dataExportOf = vi.fn()
{%- endif %}
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({
    me,
    user,
    permissions,
    groups,
    labels,
    featureGrants,
    declaredFeatures,
    featureSettings,
    secondFactorOf,
    accountDeletion,
{%- if cookiecutter.data_export != "excluded" %}
    dataExportOf,
{%- endif %}
  }),
}))
const factor = (fields: object) => ({
  data: { required: false, required_from: null, reason: null, has: false, ...fields },
})

const KEPT = {
  email_confirmed: true,
  language: '',
  created_at: '2026-01-02T12:00:00Z',
  last_login: null,
  last_used_on: '2026-03-04',
  age_checked_on: null,
  age_checked_against: null,
  age_asked_from: null,
}
{%- if cookiecutter.legal_documents != "excluded" %}
const AGREED = [
  { document: 'terms-of-service', label: '2', language: 'en', accepted_at: '2026-01-02T00:00:00Z' },
  { document: 'retired-document', label: '1.0.0', language: 'tr', accepted_at: '2025-01-02T00:00:00Z' },
]
const BOB = {
  ...KEPT,
  id: 'u2',
  username: 'bob',
  email: 'bob@x.test',
  acceptances: AGREED,
  groups: ['g1'],
  labellings: [],
}
{%- else %}
const BOB = { ...KEPT, id: 'u2', username: 'bob', email: 'bob@x.test', groups: ['g1'], labellings: [] }
{%- endif %}
const page = (id = 'u2') => PersonPage({ params: Promise.resolve({ id }) })

describe('PersonPage', () => {
  it('shows each label with why, who added it and when, and none for somebody without', async () => {
    const created_at = '2026-03-04T12:00:00Z'
    const labelled = {
      ...BOB,
      labellings: [
        { label: 'l1', name: 'Partner', reason: 'Resells us.', added_by: 'ada@x.test', created_at },
        { label: 'l2', name: 'Possible test account', reason: '', added_by: null, created_at },
      ],
    }
    user.mockResolvedValue({ data: labelled })
    const { unmount } = render(await page())

    const rows = screen.getAllByRole('listitem').map((row) => row.textContent)
    expect(rows).toContain('Partner Resells us. Added by ada@x.test on Mar 4, 2026')
    expect(rows).toContain('Possible test account Added on Mar 4, 2026')
    expect(screen.getByText('Labels')).toBeTruthy()
    unmount()

    user.mockResolvedValue({ data: BOB })
    render(await page())
    expect(screen.queryByText('Labels')).toBeNull()
  })

  it.each([
    [{ data: { count: 2 } }, true],
    [{ data: { count: 0 } }, false],
    [{ data: undefined }, false],
  ])('lets a manager label them once there is a label: %j', async (answer, offered) => {
    labels.mockResolvedValue(answer)

    render(await page())

    expect(labels).toHaveBeenCalledWith({ page_size: 1 })
    expect(screen.queryByText(/and label them/) !== null).toBe(offered)
  })

  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { id: 'u1', is_staff: false, permissions: ['users:manage:user'] } })
    user.mockResolvedValue({ data: BOB })
    permissions.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
    groups.mockResolvedValue({ data: { results: [{ id: 'g1', name: 'ops', permissions: [] }] } })
    labels.mockResolvedValue({ data: { count: 0 } })
    secondFactorOf.mockResolvedValue(factor({}))
    accountDeletion.mockResolvedValue({
      data: { deletion_mode: 'anonymize', after_days: 14, self_deletion: true, store_subscription_renews: false },
    })
    CONFIG.MFA.ENABLED = true
  })

  it('leads whoever sees every run to theirs, and nobody else', async () => {
    const { unmount } = render(await page())
    expect(screen.queryByText('See what they ran')).toBeNull()
    unmount()

    const permissions = ['users:manage:user', 'tasks:view:task_run']
    me.mockResolvedValue({ data: { id: 'u1', is_staff: false, permissions } })
    render(await page())
    expect(screen.getByRole('link', { name: 'See what they ran' }).getAttribute('href')).toBe('/task-runs?person=u2')
    expect(screen.getByText('Background tasks')).toBeTruthy()
  })

  it.each([
    [{}, 'Not set up', 'No'],
    [{ has: true, required: true, reason: 'policy' }, 'Set up', 'Yes'],
    [{ required: true, reason: 'setting', required_from: '2027-01-15' }, 'Not set up', 'From January 15, 2027'],
  ])('says whether they have two-factor and whether it is required of them: %o', async (fields, has, required) => {
    secondFactorOf.mockResolvedValue(factor(fields))

    render(await page())

    expect(secondFactorOf).toHaveBeenCalledWith('u2')
    expect(screen.getByText('Two-factor authentication').nextElementSibling?.textContent).toBe(has)
    expect(screen.getByText('Two-factor required').nextElementSibling?.textContent).toBe(required)
  })

  it('says nothing of two-factor when it cannot be read, or while MFA is off', async () => {
    secondFactorOf.mockResolvedValue({ data: undefined })
    const { unmount } = render(await page())
    expect(screen.queryByText('Two-factor authentication')).toBeNull()
    unmount()

    CONFIG.MFA.ENABLED = false
    render(await page())
    expect(secondFactorOf).toHaveBeenCalledOnce()
    expect(screen.queryByText('Two-factor authentication')).toBeNull()
  })

  it('offers a reset to whoever manages people, only of somebody else who has a factor', async () => {
    secondFactorOf.mockResolvedValue(factor({ has: true }))
    const { unmount } = render(await page())
    expect(screen.getByRole('button', { name: 'reset 2FA of bob (u2)' })).toBeTruthy()
    unmount()

    for (const [asking, fields] of [
      [{ id: 'u1', is_staff: true, permissions: [] }, { has: true }],
      [{ id: 'u2', is_staff: true, permissions: ['users:manage:user'] }, { has: true }],
      [{ id: 'u1', is_staff: false, permissions: ['users:manage:user'] }, { has: false }],
    ] as const) {
      me.mockResolvedValue({ data: asking })
      secondFactorOf.mockResolvedValue(factor(fields))
      const rendered = render(await page())
      expect(screen.queryByText(/reset 2FA/)).toBeNull()
      rendered.unmount()
    }
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('shows their photo by their name, and lets whoever manages people remove it', async () => {
    vi.stubGlobal('Image', ResolvingImage)
    const response = new Response(null, { headers: { ETag: '"v1"' } })
    user.mockResolvedValue({ data: { ...BOB, photo: '/photo?v=1' }, response })
    const { container, unmount } = render(await page())

    await waitFor(() =>
      expect(container.querySelector('h1 img')?.getAttribute('src')).toBe('http://api.example.test/photo?v=1')
    )
    expect(container.querySelector('h1 [data-slot="avatar"]')?.getAttribute('data-size')).toBe('lg')
    expect(screen.getByRole('button', { name: 'remove photo of bob (u2) at "v1"' })).toBeTruthy()
    unmount()
    vi.unstubAllGlobals()

    for (const [asking, read] of [
      // Nobody to manage them, nothing to remove, and no version to remove it at.
      [
        { id: 'u1', is_staff: true, permissions: [] },
        { data: { ...BOB, photo: '/photo?v=1' }, response },
      ],
      [
        { id: 'u1', permissions: ['users:manage:user'] },
        { data: { ...BOB, photo: null }, response },
      ],
      [{ id: 'u1', permissions: ['users:manage:user'] }, { data: { ...BOB, photo: '/photo?v=1' } }],
    ]) {
      me.mockResolvedValue({ data: asking })
      user.mockResolvedValue(read)
      const rendered = render(await page())
      expect(screen.queryByText(/^remove photo/)).toBeNull()
      rendered.unmount()
    }
  })
{%- endif %}

  it('offers whoever may delete accounts to delete somebody else, saying how', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: ['users:delete:user'] } })

    render(await page())

    expect(screen.getByRole('button', { name: 'delete bob (u2): anonymize' })).toBeTruthy()
  })

  it.each([
    ['without the permission', { id: 'u1', permissions: ['users:manage:user'] }, false],
    ['of themselves', { id: 'u2', permissions: ['users:delete:user'] }, false],
    ['of a superuser to anybody else', { id: 'u1', permissions: ['users:delete:user'] }, true],
  ])('offers no deletion %s', async (_case, asking, superuser) => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, ...asking } })
    user.mockResolvedValue({ data: { ...BOB, is_superuser: superuser } })

    render(await page())

    expect(screen.queryByText(/^delete /)).toBeNull()
    expect(accountDeletion).not.toHaveBeenCalled()
  })

  it('lets a superuser delete a superuser, and offers nothing it could not describe', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, is_superuser: true, permissions: [] } })
    user.mockResolvedValue({ data: { ...BOB, is_superuser: true } })
    const { unmount } = render(await page())
    expect(screen.getByRole('button', { name: 'delete bob (u2): anonymize' })).toBeTruthy()
    unmount()

    accountDeletion.mockResolvedValue({ data: undefined })
    render(await page())
    expect(screen.queryByText(/^delete /)).toBeNull()
  })
{%- if cookiecutter.data_export != "excluded" %}

  it('offers a copy of their data to whoever may have it prepared, and says how the last stands', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: ['users:export:user'] } })
    user.mockResolvedValue({ data: { ...BOB, is_active: true } })
    const failed = { id: 'e1', status: 'failed', by_staff: true, created_at: '2026-12-01T10:00:00Z' }
    dataExportOf.mockResolvedValue({ data: { latest: failed, next_at: null } })

    render(await page())

    expect(dataExportOf).toHaveBeenCalledWith('u2')
    expect(screen.getByRole('button', { name: 'export bob (u2)' })).toBeTruthy()
    expect(screen.getByText('Copy of their data').nextElementSibling?.textContent).toBe(
      'Failed, asked for Dec 1, 2026, 10:00 AM'
    )
  })

  it.each([
    ['while one is being prepared', { latest: { status: 'queued' }, next_at: null }, 'Being prepared'],
    ['before the next may be asked for', { latest: null, next_at: '2026-12-02T10:00:00Z' }, 'Never made'],
  ])('only says how it stands %s', async (_when, standing, said) => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: ['users:export:user'] } })
    user.mockResolvedValue({ data: { ...BOB, is_active: true } })
    dataExportOf.mockResolvedValue({ data: standing })

    render(await page())

    expect(screen.queryByText(/^export /)).toBeNull()
    expect(screen.getByText('Copy of their data').nextElementSibling?.textContent).toBe(said)
  })

  it('says nothing of a copy to anybody else, nor when it could not be read', async () => {
    user.mockResolvedValue({ data: { ...BOB, is_active: true } })
    const { unmount } = render(await page())
    expect(dataExportOf).not.toHaveBeenCalled()
    expect(screen.queryByText('Copy of their data')).toBeNull()
    unmount()

    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: ['users:export:user'] } })
    dataExportOf.mockResolvedValue({ data: undefined })
    render(await page())
    expect(screen.queryByText('Copy of their data')).toBeNull()
    expect(screen.queryByText(/^export /)).toBeNull()
  })
{%- endif %}

  const said = (label: string) => screen.queryByText(label)?.nextElementSibling?.textContent

  it('says what is kept about them', async () => {
    const kept = { language: 'en', last_login: '2026-02-03T12:00:00Z' }
    user.mockResolvedValue({ data: { ...BOB, ...kept } })
    const { unmount } = render(await page())

    expect(said('Email')).toBe('bob@x.test (confirmed)')
    expect(said('Username')).toBe('bob')
    expect(said('Language')).toBe('English')
    expect(said('Joined')).toBe('Jan 2, 2026')
    expect(said('Last sign-in')).toBe('Feb 3, 2026')
    expect(said('Last used')).toBe('Mar 4, 2026')
    expect(said('Age check')).toBeUndefined()
    unmount()

    user.mockResolvedValue({ data: { ...BOB, username: null, email_confirmed: false } })
    render(await page())
    expect(said('Email')).toBe('bob@x.test (not confirmed)')
    expect(said('Username')).toBeUndefined()
    expect(said('Language')).toBe("Their browser's")
    expect(said('Last sign-in')).toBe('Never')
  })

  it.each([true, false])('says when and why mail to them comes back; writing again offered: %s', async (manages) => {
    if (!manages) me.mockResolvedValue({ data: { id: 'u9', is_staff: true, is_superuser: false, permissions: [] } })
    const refused = { email_refused_at: '2026-02-03T04:05:00Z', email_refused_reason: 'No such user' }
    user.mockResolvedValue({ data: { ...BOB, ...refused } })

    render(await page())

    expect(screen.getByText('Mail comes back')).toBeTruthy()
    expect(screen.getByText(/^Last on Feb 3, 2026, so notices skip email\./).textContent).toBe(
      'Last on Feb 3, 2026, so notices skip email. No such user'
    )
    expect(screen.queryByRole('button', { name: 'write again to u2' }) !== null).toBe(manages)
  })

  it.each([
    [{ age_checked_on: '2026-05-06', age_checked_against: 16 }, 'At least 16 on May 6, 2026'],
    [{ age_asked_from: '2027-01-15' }, 'Asked for from Jan 15, 2027'],
  ])('says how their age stands: %o', async (fields, told) => {
    user.mockResolvedValue({ data: { ...BOB, ...fields } })

    render(await page())

    expect(said('Age check')).toBe(told)
  })
{%- if cookiecutter.phone != "excluded" %}

  it.each([
    [{ phone: '+4915112345678', phone_verified: true }, '+4915112345678 (confirmed)'],
    [{ phone: '+4915112345678', phone_verified: false }, '+4915112345678 (not confirmed)'],
    [{ phone: null, phone_verified: false }, 'No number'],
  ])('says their phone number and whether it is theirs: %o', async (fields, told) => {
    user.mockResolvedValue({ data: { ...BOB, ...fields } })
    const { unmount } = render(await page())
    expect(said('Phone number')).toBe(told)
    unmount()

    CONFIG.ACCOUNTS.PHONE.ENABLED = false
    render(await page())
    expect(said('Phone number')).toBeUndefined()
    CONFIG.ACCOUNTS.PHONE.ENABLED = true
  })
{%- endif %}

  it('reads the account the address names', async () => {
    render(await page('u2'))

    expect(user).toHaveBeenCalledWith('u2')
    expect(screen.getByRole('heading').textContent).toBe('bob')
    expect(screen.getByTestId('description').textContent).toBe('bob@x.test')
    expect(screen.getByRole('link', { name: 'Back to people' }).getAttribute('href')).toBe('/people')
  })

  it('lets whoever manages people change it', async () => {
    render(await page())

    expect(
      screen.getByText(
        'manage bob with [{"name":"users:manage:user","label":"Manage people"}] in [{"value":"g1","label":"ops"}]'
      )
    ).toBeTruthy()
    // Only the groups they are in, named; the form searches for the rest.
    expect(groups).toHaveBeenCalledWith({ id__in: ['g1'], page_size: 100 })
  })

  it.each([
    ['in none', []],
    ['whose groups were left out', undefined],
  ])('reads no groups for somebody %s', async (_case, held) => {
    user.mockResolvedValue({ data: { ...BOB, groups: held } })

    render(await page())

    expect(screen.getByText(/in \[\]$/)).toBeTruthy()
    expect(groups).not.toHaveBeenCalled()
  })

  it('manages with no permissions or groups to offer when they cannot be read', async () => {
    permissions.mockResolvedValue({ data: undefined })
    groups.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText('manage bob with [] in []')).toBeTruthy()
  })
{%- if cookiecutter.legal_documents != "excluded" %}

  it('shows each document they agreed to, by its title where the web app still has one', async () => {
    render(await page())

    const agreed = screen.getByText('Agreed to').nextElementSibling!
    expect(Array.from(agreed.querySelectorAll('li')).map((item) => item.textContent)).toEqual([
      'Terms of Service, version 2 (English), on Jan 2, 2026',
      'retired-document, version 1.0.0 (Türkçe), on Jan 2, 2025',
    ])
    // The very version, on the site rather than this admin host.
    expect(Array.from(agreed.querySelectorAll('a')).map((link) => link.getAttribute('href'))).toEqual([
      'http://example.test/docs/legal/terms-of-service/v2',
      'http://example.test/docs/legal/retired-document/v1.0.0',
    ])
  })
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

  it('says so where they agreed to none', async () => {
    user.mockResolvedValue({ data: { ...BOB, acceptances: [] } })

    render(await page())

    expect(screen.getByText('Agreed to').nextElementSibling?.textContent).toBe('None')
  })
{%- endif %}

  it('only shows it to staff who may read but not manage', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: [] } })

    render(await page())

    expect(screen.getByText('You can read this account, but not change it.')).toBeTruthy()
    expect(screen.queryByText(/manage bob/)).toBeNull()
  })

  it('says somebody else changes your own', async () => {
    me.mockResolvedValue({ data: { id: 'u2', is_staff: true, permissions: ['users:manage:user'] } })

    render(await page())

    expect(screen.getByText('This is you. Somebody else changes what you may do.')).toBeTruthy()
    expect(screen.queryByText(/manage bob/)).toBeNull()
  })

  it.each([
    ['nobody asking', { data: undefined }, { data: BOB }],
    ['nobody there', { data: { id: 'u1', is_staff: true, permissions: [] } }, { data: undefined }],
    ['somebody who reads nobody', { data: { id: 'u1', is_staff: false, permissions: [] } }, { data: BOB }],
  ])('is not found for %s', async (_case, asking, read) => {
    me.mockResolvedValue(asking)
    user.mockResolvedValue(read)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('offers support to sign in as an active person, not a superuser nor themselves', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: ['users:impersonate:user'] } })
    user.mockResolvedValue({ data: { ...BOB, is_active: true, is_superuser: false } })

    const { unmount } = render(await page())
    expect(screen.getByRole('button').textContent).toBe('sign in as bob (u2) into http://example.test')
    unmount()

    for (const person of [
      { ...BOB, is_active: true, is_superuser: true },
      { ...BOB, is_active: false, is_superuser: false },
      { ...BOB, id: 'u1', is_active: true, is_superuser: false },
    ]) {
      user.mockResolvedValue({ data: person })
      const rendered = render(await page(person.id))
      expect(screen.queryByText(/sign in as/)).toBeNull()
      rendered.unmount()
    }
  })

  it('offers nobody to staff without the permission', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: [] } })
    user.mockResolvedValue({ data: { ...BOB, is_active: true, is_superuser: false } })

    render(await page())

    expect(screen.queryByText(/sign in as/)).toBeNull()
  })
{%- endif %}

  it("shows staff a person's features and settings, with the changes to whoever may grant them", async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: ['features:grant:feature'] } })
    featureGrants.mockResolvedValue({ data: { results: [{ id: 'g1' }] } })
    declaredFeatures.mockResolvedValue({ data: [{ name: 'webhooks' }] })
    featureSettings.mockResolvedValue({ data: [{ name: 'two_factor_required' }] })

    render(await page())

    expect(featureGrants).toHaveBeenCalledWith({ holder: 'u2' })
    expect(featureSettings).toHaveBeenCalledWith('u2')
    expect(screen.getByText(/^features /).textContent).toBe(
      'features ' +
        JSON.stringify({ holder: 'u2', grants: [{ id: 'g1' }], declared: [{ name: 'webhooks' }], mayGrant: true })
    )
    expect(screen.getByText(/^settings /).textContent).toBe(
      'settings ' + JSON.stringify({ holder: 'u2', settings: [{ name: 'two_factor_required' }], mayForce: true })
    )
  })

  it('shows them empty when the backend answers nothing, and read only to staff without the permission', async () => {
    me.mockResolvedValue({ data: { id: 'u1', is_staff: true, permissions: [] } })
    featureGrants.mockResolvedValue({ data: undefined })
    declaredFeatures.mockResolvedValue({ data: undefined })
    featureSettings.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText(/^features /).textContent).toBe(
      'features ' + JSON.stringify({ holder: 'u2', grants: [], declared: [], mayGrant: false })
    )
    expect(screen.getByText(/^settings /).textContent).toBe(
      'settings ' + JSON.stringify({ holder: 'u2', settings: [], mayForce: false })
    )
  })
})
