import NewInvitationPage from '@/app/admin/invitations/new/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/config/public', () => ({ CONFIG: { INVITATIONS: { ENABLED: true } } }))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-invitations/InviteForm', () => ({
  InviteForm: ({ permissions }: { permissions: unknown }) => <p>invite with {JSON.stringify(permissions)}</p>,
}))
const me = vi.fn()
const permissions = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, permissions }) }))

describe('NewInvitationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({
      data: { is_staff: false, is_superuser: false, permissions: ['invitations:issue:invitation'] },
    })
    permissions.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
  })

  it('offers the form with what there is to give, and the way back', async () => {
    render(await NewInvitationPage())

    expect(screen.getByRole('heading').textContent).toBe('Invite someone')
    expect(screen.getByTestId('description').textContent).toMatch(/^They get an email/)
    expect(screen.getByText('invite with [{"name":"users:manage:user","label":"Manage people"}]')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to invitations' }).getAttribute('href')).toBe('/invitations')
  })

  it('offers nothing to give when that cannot be read', async () => {
    permissions.mockResolvedValue({ data: undefined })

    render(await NewInvitationPage())

    expect(screen.getByText('invite with []')).toBeTruthy()
  })

  it.each([{ data: undefined }, { data: { is_staff: true, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who may not invite',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(NewInvitationPage()).rejects.toThrow('NEXT_NOT_FOUND')
    }
  )
})
