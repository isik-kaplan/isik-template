import { bulkActsOffered, looks } from '@/__tests__/support/looks'
import JoinLinksPage from '@/app/admin/join-links/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test', INVITATIONS: { ENABLED: true } } }))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
vi.mock('@/components/app-invitations/JoinLinkActions', () => ({
  JoinLinkActions: ({ id, used, revoked }: { id: string; used: boolean; revoked: boolean }) => (
    <span>
      act {id} {String(used)} {String(revoked)}
    </span>
  ),
}))
vi.mock('@/components/app-invitations/JoinLinkUrl', () => ({
  JoinLinkUrl: ({ url, label }: { url: string; label: string }) => (
    <span>
      {label}: {url}
    </span>
  ),
}))
const me = vi.fn()
const joinLinks = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, joinLinks }) }))

const page = () => JoinLinksPage({ searchParams: Promise.resolve({}) })
const MAKER = { is_staff: false, is_superuser: false, permissions: ['invitations:issue:public_invitation'] }

describe('JoinLinksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: MAKER })
    joinLinks.mockResolvedValue({
      data: {
        total_pages: 1,
        results: [
          {
            id: 'l1',
            label: 'Onboarding',
            token: 'tok1',
            is_revoked: false,
            max_uses: 5,
            redemption_count: 2,
            expires_at: '2027-01-02T12:00:00Z',
          },
          {
            id: 'l2',
            label: 'Event',
            token: 'tok2',
            is_revoked: true,
            max_uses: null,
            redemption_count: 0,
            expires_at: null,
          },
        ],
      },
    })
  })

  it('lists each link on the site itself, with its uses and expiry, and what may be done to it', async () => {
    render(await page())
    expect(looks()).toMatchInlineSnapshot(`
      [
        " |  |  | ",
        "Name (sorts) |  |  | font-medium hover:underline",
        "Link |  |  | ",
        "Used |  |  | ",
        "Expires (sorts) |  |  | ",
        " |  |  | ",
      ]
    `)
    expect(bulkActsOffered()).toMatchInlineSnapshot(`
      [
        "Revoke",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Join links')
    expect(screen.getByRole('link', { name: 'New join link' }).getAttribute('href')).toBe('/join-links/new')
    expect(JSON.parse(screen.getByTestId('filters').textContent!)).toEqual([
      { name: 'search', label: 'Search', placeholder: 'Name', kind: 'search' },
      {
        name: 'is_revoked',
        label: 'Revoked',
        anyLabel: 'Any',
        options: [
          { value: 'true', label: 'Revoked' },
          { value: 'false', label: 'Not revoked' },
        ],
        kind: 'boolean',
      },
      {
        name: 'ordering',
        fields: ['created_at', 'expires_at', 'label'],
        kind: 'ordering',
      },
    ])
    expect(screen.getByTestId('description').textContent).toMatch(/^Links anyone can sign up through/)
    expect(screen.getByRole('region', { name: 'Join links' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      '',
      'Name',
      'Link',
      'Used',
      'Expires',
      '',
    ])
    expect(screen.getByText('pages 1')).toBeTruthy()
    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((each) =>
        within(each)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      [
        '',
        'Onboarding',
        'Link for Onboarding: http://example.test/auth/invitation/tok1',
        '2 of 5',
        'Jan 2, 2027',
        'act l1 true false',
      ],
      ['', 'Event', 'Revoked', '0', 'Never', 'act l2 false true'],
    ])
    expect(rows.map((each) => within(each).getByRole('link').getAttribute('href'))).toEqual([
      '/join-links/l1',
      '/join-links/l2',
    ])
    // A revoked link stays shut, so only open ones are picked.
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Pick every row on this page',
      'Pick Onboarding',
    ])
  })

  it('shows staff the links with nothing to change', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.queryByRole('link', { name: 'New join link' })).toBeNull()
    expect(screen.getAllByRole('columnheader')).toHaveLength(4)
    expect(screen.queryByText(/^act /)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('reads an unanswered list as an empty one', async () => {
    joinLinks.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText('No join links yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })

  it('says when nothing matches what was asked', async () => {
    joinLinks.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await JoinLinksPage({ searchParams: Promise.resolve({ search: 'nothing' }) }))

    expect(screen.getByText('No join links match.')).toBeTruthy()
  })

  it.each([{ data: undefined }, { data: { is_staff: false, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who may not see them',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    }
  )
})
