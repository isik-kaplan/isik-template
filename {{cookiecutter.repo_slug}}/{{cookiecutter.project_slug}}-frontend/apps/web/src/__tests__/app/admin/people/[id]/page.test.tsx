import PersonPage from '@/app/admin/people/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({
  DOMAIN: 'example.test',
  LEGAL_DOCUMENTS: { ENABLED: true },
  MFA: { ENABLED: true },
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
{%- if cookiecutter.impersonation != "excluded" %}
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
vi.mock('@/components/app-admin/ImpersonateButton', () => ({
  ImpersonateButton: ({ person, appHref }: { person: { id: string; name: string }; appHref: string }) => (
    <button type="button">{`sign in as ${person.name} (${person.id}) into ${appHref}`}</button>
  ),
}))
{%- endif %}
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
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-people/ManageUserForm', () => ({
  ManageUserForm: ({
    user,
    permissions,
    groups,
  }: {
    user: { username: string }
    permissions: unknown
    groups: unknown
  }) => (
    <p>
      manage {user.username} with {JSON.stringify(permissions)} in {JSON.stringify(groups)}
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
const featureGrants = vi.fn()
const declaredFeatures = vi.fn()
const featureSettings = vi.fn()
const secondFactorOf = vi.fn()
const accountDeletion = vi.fn()
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({
    me,
    user,
    permissions,
    groups,
    featureGrants,
    declaredFeatures,
    featureSettings,
    secondFactorOf,
    accountDeletion,
  }),
}))
const factor = (fields: object) => ({
  data: { required: false, required_from: null, reason: null, has: false, ...fields },
})

{%- if cookiecutter.legal_documents != "excluded" %}
const AGREED = [
  { document: 'terms-of-service', label: '2', language: 'en', accepted_at: '2026-01-02T00:00:00Z' },
  { document: 'retired-document', label: '1.0.0', language: 'tr', accepted_at: '2025-01-02T00:00:00Z' },
]
const BOB = { id: 'u2', username: 'bob', email: 'bob@x.test', acceptances: AGREED, groups: ['g1'] }
{%- else %}
const BOB = { id: 'u2', username: 'bob', email: 'bob@x.test', groups: ['g1'] }
{%- endif %}
const page = (id = 'u2') => PersonPage({ params: Promise.resolve({ id }) })

describe('PersonPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { id: 'u1', is_staff: false, permissions: ['users:manage:user'] } })
    user.mockResolvedValue({ data: BOB })
    permissions.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
    groups.mockResolvedValue({ data: { results: [{ id: 'g1', name: 'ops', permissions: [] }] } })
    secondFactorOf.mockResolvedValue(factor({}))
    accountDeletion.mockResolvedValue({
      data: { deletion_mode: 'anonymize', after_days: 14, self_deletion: true, store_subscription_renews: false },
    })
    CONFIG.MFA.ENABLED = true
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
      'Terms of Service, version 2 (en), at 2026-01-02T00:00:00Z',
      'retired-document, version 1.0.0 (tr), at 2025-01-02T00:00:00Z',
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
