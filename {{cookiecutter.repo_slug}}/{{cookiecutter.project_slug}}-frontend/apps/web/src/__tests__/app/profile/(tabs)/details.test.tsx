import ProfileDetailsPage from '@/app/profile/(tabs)/details/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The rows shown follow the generated requirement, so it is pinned to one that shows them all.
vi.mock('@/config/names', () => ({ nameRequirement: () => 'username_with_optional_full' }))
const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({ requireSession: () => requireSession(), getLanguage: async () => 'en' }))
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('@/lib/photoUrl', () => ({
  photoUrl: async (photo?: string) => photo && `http://api.example.test${photo}`,
}))
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
{%- endif %}
const me = vi.fn()
const accountDeletion = vi.fn()
{%- if cookiecutter.data_export != "excluded" %}
const dataExports = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, accountDeletion, dataExports }) }))
const DataExport = vi.fn((_props: object) => <p>export</p>)
vi.mock('@/components/app-auth/DataExport', () => ({ DataExport: (props: object) => DataExport(props) }))
{%- else %}
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, accountDeletion }) }))
{%- endif %}
const AccountHistory = vi.fn((_props: object) => <p>history</p>)
vi.mock('@/components/app-auth/AccountHistory', () => ({ AccountHistory: (props: object) => AccountHistory(props) }))
const DeleteAccount = vi.fn((_props: object) => <p>delete</p>)
vi.mock('@/components/app-auth/DeleteAccount', () => ({ DeleteAccount: (props: object) => DeleteAccount(props) }))

const DELETION = { deletion_mode: 'erase', after_days: 14, self_deletion: true, store_subscription_renews: false }

const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('ProfileDetailsPage', () => {
  beforeEach(() => {
    requireSession.mockResolvedValue({ user: { id: 'u1', username: 'jane', email: 'jane@test.test' } })
    accountDeletion.mockResolvedValue({ data: DELETION })
{%- if cookiecutter.data_export != "excluded" %}
    dataExports.mockResolvedValue({ data: undefined })
{%- endif %}
  })

  it("renders the visitor's details from the API, and their history narrowed by the address bar", async () => {
    me.mockResolvedValue({
      data: { id: 'u1', username: 'jane', email: 'jane@test.test', first_name: 'Jane', last_name: 'Doe' },
    })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({ action: 'update' }) }))

    expect(valueOf('Username')).toBe('jane')
    expect(valueOf('First name')).toBe('Jane')
    expect(valueOf('Last name')).toBe('Doe')
    expect(screen.getByText('history')).toBeTruthy()
    expect(AccountHistory).toHaveBeenCalledWith({ userId: 'u1', asked: { action: 'update' } })
    expect(DeleteAccount).toHaveBeenCalledWith({ deletion: DELETION })
    // Where the question about legal documents leads.
    expect(document.getElementById('delete-account')?.textContent).toBe('delete')
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('shows the photo and its buttons only while photos are on', async () => {
    const jane = { id: 'u1', username: 'jane', email: 'jane@test.test', photo: '/photo?v=1', photos_on: true }
    const response = new Response(null, { headers: { ETag: '"v1"' } })
    me.mockResolvedValue({ data: jane, response })
    const { unmount } = render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeTruthy()
    unmount()

    me.mockResolvedValue({ data: { ...jane, photo: null, photos_on: false }, response })
    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))
    expect(screen.queryByRole('button', { name: /photo/ })).toBeNull()
  })
{%- endif %}

  it('offers no deletion it could not describe', async () => {
    me.mockResolvedValue({ data: undefined })
    accountDeletion.mockResolvedValue({ data: undefined })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(screen.queryByText('delete')).toBeNull()
  })

  it('offers no deletion while people may not delete their own account', async () => {
    me.mockResolvedValue({ data: undefined })
    accountDeletion.mockResolvedValue({ data: { ...DELETION, self_deletion: false } })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(screen.queryByText('delete')).toBeNull()
  })

  it("falls back to the session's own details, names unset, when the API cannot answer", async () => {
    me.mockResolvedValue({ data: undefined })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(valueOf('Username')).toBe('jane')
    expect(valueOf('Email')).toBe('jane@test.test')
    expect(valueOf('First name')).toBe('Not set')
    expect(valueOf('Last name')).toBe('Not set')
  })
{%- if cookiecutter.data_export != "excluded" %}

  it.each([
    ['nothing the API refused, as it does support', undefined, false],
    ['nothing while it is switched off', { enabled: false, exports: [] }, false],
    ['what staff prepared even then', { enabled: false, exports: [{ id: 'e1' }] }, true],
    ['the panel while it is on', { enabled: true, exports: [] }, true],
  ])('shows of their data %s', async (_what, standing, shown) => {
    me.mockResolvedValue({ data: undefined })
    dataExports.mockResolvedValue({ data: standing })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(screen.queryByText('export') !== null).toBe(shown)
    if (shown) expect(DataExport).toHaveBeenLastCalledWith({ standing })
  })
{%- endif %}
})
