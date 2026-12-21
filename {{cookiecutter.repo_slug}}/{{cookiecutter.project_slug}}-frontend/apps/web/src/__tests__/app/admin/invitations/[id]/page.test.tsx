import InvitationPage from '@/app/admin/invitations/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const config = vi.hoisted(() => ({ CONFIG: { INVITATIONS: { ENABLED: true } } }))
vi.mock('@/config/public', () => config)
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-invitations/WithdrawInvitationButton', () => ({
  WithdrawInvitationButton: ({ id }: { id: string }) => <button type="button">withdraw {id}</button>,
}))
const me = vi.fn()
const invitation = vi.fn()
const permissions = vi.fn()
const groups = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, invitation, permissions, groups }) }))

const INVITER = { is_staff: false, is_superuser: false, permissions: ['invitations:issue:invitation'] }
const PENDING = {
  id: 'i1',
  email: 'new@x.test',
  status: 'pending',
  expired: false,
  expires_at: '2027-01-02T12:00:00Z',
  strict_to_email: true,
  grants_is_staff: true,
  grants_is_superuser: false,
  grants_permissions: ['users:manage:user', 'retired:perm'],
  grants_groups: ['g1', 'g2'],
  issued_by_name: 'Boss',
  accepted_by: null,
  accepted_by_name: null,
  created_at: '2026-12-01T09:30:00Z',
}
const page = (id = 'i1') => InvitationPage({ params: Promise.resolve({ id }) })

// Each row of the panel as label to value.
const fields = () =>
  Object.fromEntries(
    [...document.querySelectorAll('.divide-y > div')].map((row) => [
      row.children[0].textContent,
      row.children[1].textContent,
    ])
  )

describe('InvitationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    config.CONFIG.INVITATIONS.ENABLED = true
    me.mockResolvedValue({ data: INVITER })
    invitation.mockResolvedValue({ data: PENDING })
    permissions.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
    groups.mockResolvedValue({ data: { results: [{ id: 'g1', name: 'ops' }] } })
  })

  it('names everything accepting gives, where it stands and who sent it, offering to withdraw it', async () => {
    render(await page('i1'))

    expect(invitation).toHaveBeenCalledWith('i1')
    expect(groups).toHaveBeenCalledWith({ id__in: ['g1', 'g2'], page_size: 2 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('new@x.test')
    expect(screen.getByRole('link', { name: 'Back to invitations' }).getAttribute('href')).toBe('/invitations')
    expect(fields()).toEqual({
      Status: 'Pending',
      Rank: 'Staff',
      // A permission nothing declares any more shows as it is.
      Permissions: 'Manage people · retired:perm',
      Groups: "ops · A group you can't see",
      'Only this address': 'Yes',
      'Invited by': 'Boss',
      Sent: 'Dec 1, 2026, 9:30 AM',
      Expires: 'Jan 2, 2027, 12:00 PM',
    })
    expect(screen.getByRole('button', { name: 'withdraw i1' })).toBeTruthy()
  })

  it('links the account an accepted one made, and offers nothing to do to it', async () => {
    invitation.mockResolvedValue({
      data: {
        ...PENDING,
        status: 'accepted',
        expires_at: null,
        strict_to_email: false,
        grants_is_staff: true,
        grants_is_superuser: true,
        grants_permissions: [],
        grants_groups: [],
        issued_by_name: null,
        accepted_by: 'u9',
        accepted_by_name: 'Newcomer',
      },
    })
    permissions.mockResolvedValue({ data: undefined })

    render(await page())

    expect(groups).not.toHaveBeenCalled()
    expect(fields()).toMatchObject({
      Status: 'Accepted',
      // A superuser is staff's superset, so it is named alone.
      Rank: 'Superuser',
      Permissions: 'None',
      Groups: 'None',
      'Only this address': 'No',
      'Invited by': 'Deleted account',
      Expires: 'Never',
      'Accepted by': 'Newcomer',
    })
    expect(screen.getByRole('link', { name: 'Newcomer' }).getAttribute('href')).toBe('/people/u9')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['declined', false, 'Declined', { data: undefined }],
    ['pending', true, 'Expired', { data: {} }],
  ])('says a %s one (expired: %s) stands as %s', async (status, expired, said, answer) => {
    invitation.mockResolvedValue({
      data: { ...PENDING, status, expired, grants_is_staff: false, grants_groups: ['g1'] },
    })
    // Groups it may not read, or a page of them without its rows.
    groups.mockResolvedValue(answer)

    render(await page())

    expect(fields()).toMatchObject({
      Status: said,
      Rank: 'Neither staff nor superuser',
      Groups: "A group you can't see",
    })
  })

  it('shows staff who may not invite the invitation, with no way to withdraw it', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['nobody', { data: undefined }, { data: PENDING }],
    ['somebody who may not see invitations', { data: { is_staff: false, permissions: [] } }, { data: PENDING }],
    ['an invitation that is gone', { data: INVITER }, { data: undefined }],
  ])('is not found for %s', async (_, asker, answer) => {
    me.mockResolvedValue(asker)
    invitation.mockResolvedValue(answer)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
