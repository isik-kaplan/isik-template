import StaffTokenPage from '@/app/admin/tokens/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/config/public', () => ({ CONFIG: { PERSONAL_ACCESS_TOKENS: { ENABLED: true } } }))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/RevokeTokenButton', () => ({
  RevokeTokenButton: ({ id, gone }: { id: string; gone: string }) => (
    <button type="button">
      revoke {id} then {gone}
    </button>
  ),
}))
const me = vi.fn()
const staffPersonalAccessToken = vi.fn()
const personalAccessTokenScopes = vi.fn()
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({ me, staffPersonalAccessToken, personalAccessTokenScopes }),
}))

const MANAGER = { is_staff: false, is_superuser: false, permissions: ['users:manage:user'] }
const TOKEN = {
  id: 't1',
  user: 'u2',
  owner: 'bob@x.test',
  name: 'ci',
  scopes: ['users:manage:user', 'groups:read'],
  created_at: '2026-11-01T09:30:00Z',
  expires_at: '2027-01-02T12:00:00Z',
  last_used_at: '2026-12-01T09:30:00Z',
}
const page = (id = 't1') => StaffTokenPage({ params: Promise.resolve({ id }) })

const fields = () =>
  Object.fromEntries(
    [...document.querySelectorAll('.divide-y > div')].map((row) => [
      row.children[0].textContent,
      row.children[1].textContent,
    ])
  )

describe('StaffTokenPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: MANAGER })
    staffPersonalAccessToken.mockResolvedValue({ data: TOKEN })
    personalAccessTokenScopes.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
  })

  it('names the owner, each scope and when it was made, last used and runs out, with a way to revoke it', async () => {
    render(await page('t1'))

    expect(staffPersonalAccessToken).toHaveBeenCalledWith('t1')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('ci')
    expect(screen.getByRole('link', { name: 'Back to tokens' }).getAttribute('href')).toBe('/tokens')
    expect(fields()).toEqual({
      Owner: 'bob@x.test',
      // A scope the asker could not hand out has no label here, so it shows as its name.
      Scopes: 'Manage people · groups:read',
      Made: 'Nov 1, 2026, 9:30 AM',
      Expires: 'Jan 2, 2027, 12:00 PM',
      'Last used': 'Dec 1, 2026, 9:30 AM',
    })
    expect(screen.getByRole('link', { name: 'bob@x.test' }).getAttribute('href')).toBe('/people/u2')
    expect(screen.getByRole('button', { name: 'revoke t1 then /tokens' })).toBeTruthy()
  })

  it('says one with no scopes reads only the open, and one never used or ending says never', async () => {
    staffPersonalAccessToken.mockResolvedValue({ data: { ...TOKEN, scopes: [], expires_at: null, last_used_at: null } })
    personalAccessTokenScopes.mockResolvedValue({ data: undefined })

    render(await page())

    expect(fields()).toMatchObject({
      Scopes: 'Reads only what needs no permission',
      Expires: 'Never',
      'Last used': 'Never',
    })
  })

  it('shows staff who may not revoke the token, with no way to', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['nobody', { data: undefined }, { data: TOKEN }],
    ['somebody who may not see tokens', { data: { is_staff: false, permissions: [] } }, { data: TOKEN }],
    ['a token that is gone', { data: MANAGER }, { data: undefined }],
  ])('is not found for %s', async (_, asker, answer) => {
    me.mockResolvedValue(asker)
    staffPersonalAccessToken.mockResolvedValue(answer)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
