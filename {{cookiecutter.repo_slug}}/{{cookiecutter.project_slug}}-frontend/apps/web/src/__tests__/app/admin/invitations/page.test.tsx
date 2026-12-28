import { bulkActsOffered, looks } from '@/__tests__/support/looks'
import InvitationsPage from '@/app/admin/invitations/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
const config = vi.hoisted(() => ({ CONFIG: { INVITATIONS: { ENABLED: true } } }))
vi.mock('@/config/public', () => config)
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
vi.mock('@/components/app-invitations/WithdrawInvitationButton', () => ({
  WithdrawInvitationButton: ({ id }: { id: string }) => <button type="button">withdraw {id}</button>,
}))
const me = vi.fn()
const invitations = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, invitations }) }))

const page = (asked: Record<string, string> = {}) => InvitationsPage({ searchParams: Promise.resolve(asked) })
const row = (status: string, extra: object = {}) => ({
  id: status,
  email: `${status}@x.test`,
  status,
  expired: false,
  expires_at: null,
  grants_is_staff: false,
  grants_is_superuser: false,
  grants_permissions: [],
  grants_groups: [],
  issued_by_name: 'Boss',
  accepted_by: null,
  ...extra,
})
const INVITER = { is_staff: false, is_superuser: false, permissions: ['invitations:issue:invitation'] }

describe('InvitationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    config.CONFIG.INVITATIONS.ENABLED = true
    me.mockResolvedValue({ data: INVITER })
    invitations.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          row('pending', { grants_is_superuser: true, grants_is_staff: true, expires_at: '2027-01-02T12:00:00Z' }),
          row('accepted', {
            grants_is_staff: true,
            grants_permissions: ['users:manage:user', 'users:view:user'],
            accepted_by: 'u9',
          }),
          row('declined', {
            grants_groups: ['g1', 'g2'],
            grants_permissions: ['users:view:user'],
            issued_by_name: null,
          }),
          row('lapsed', { status: 'pending', expired: true, grants_groups: ['g1'] }),
        ],
      },
    })
  })

  it('lists who was invited, what it gives and where it stands, offering to withdraw the pending', async () => {
    render(await page({ status: 'pending' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        " |  |  | ",
        "Email (sorts) |  |  | font-medium hover:underline",
        "Gives |  | text-muted-foreground | ",
        "Status |  |  | ",
        "Invited by |  |  | ",
        "Expires (sorts) |  |  | ",
        " |  | text-right | ",
      ]
    `)
    expect(bulkActsOffered()).toMatchInlineSnapshot(`
      [
        "Withdraw",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Invitations')
    expect(screen.getByRole('link', { name: 'Invite someone' }).getAttribute('href')).toBe('/invitations/new')
    expect(JSON.parse(screen.getByTestId('filters').textContent!)).toEqual([
      { name: 'search', label: 'Search', placeholder: 'Email address', kind: 'search' },
      {
        name: 'status',
        label: 'Status',
        anyLabel: 'Any',
        options: [
          { value: 'pending', label: 'Pending' },
          { value: 'accepted', label: 'Accepted' },
          { value: 'declined', label: 'Declined' },
        ],
        kind: 'one',
      },
      {
        name: 'ordering',
        fields: ['created_at', 'expires_at', 'email'],
        kind: 'ordering',
      },
    ])
    expect(screen.getByTestId('description').textContent).toBe(
      'People invited by email, with what they will be able to do once they sign up.'
    )
    expect(screen.getByRole('region', { name: 'Invitations' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      '',
      'Email',
      'Gives',
      'Status',
      'Invited by',
      'Expires',
      '',
    ])
    expect(invitations).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }))
    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((each) =>
        within(each)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['', 'pending@x.test', 'Superuser', 'Pending', 'Boss', 'Jan 2, 2027', 'withdraw pending'],
      ['', 'accepted@x.test', 'Staff · 2 permissions', 'Accepted', 'Boss', 'Never', ''],
      ['', 'declined@x.test', '1 permission · 2 groups', 'Declined', 'Deleted account', 'Never', ''],
      ['', 'lapsed@x.test', '1 group', 'Expired', 'Boss', 'Never', 'withdraw lapsed'],
    ])
    // Only the pending ones may be withdrawn, so only those are picked.
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Pick every row on this page',
      'Pick pending@x.test',
      'Pick lapsed@x.test',
    ])
    // Each opens its own page, which names everything it gives.
    expect(rows.map((each) => within(each).getByRole('link').getAttribute('href'))).toEqual([
      '/invitations/pending',
      '/invitations/accepted',
      '/invitations/declined',
      '/invitations/lapsed',
    ])
    expect(screen.getByText('pages 2')).toBeTruthy()
  })

  it('says when nothing matches what was asked', async () => {
    invitations.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ search: 'nobody' }))

    expect(screen.getByText('No invitations match.')).toBeTruthy()
  })

  it('says what an invitation giving nothing gives', async () => {
    invitations.mockResolvedValue({ data: { total_pages: 0, results: [row('pending')] } })

    render(await page())

    expect(screen.getByText('Nothing extra')).toBeTruthy()
  })

  it('shows staff the list with nothing to change', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.queryByRole('link', { name: 'Invite someone' })).toBeNull()
    // No action column for somebody who may not act.
    expect(screen.getAllByRole('columnheader')).toHaveLength(5)
    expect(screen.queryByText(/^withdraw /)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('reads an unanswered list as an empty one', async () => {
    invitations.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText('Nobody has been invited yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })

  it.each([
    [{ data: undefined }, true],
    [{ data: { is_staff: false, is_superuser: false, permissions: [] } }, true],
    [{ data: { is_staff: true, is_superuser: true, permissions: [] } }, false],
  ])('is not found for somebody who may not see them, or while they are off', async (answer, on) => {
    me.mockResolvedValue(answer)
    config.CONFIG.INVITATIONS.ENABLED = on

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
