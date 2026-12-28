import { looks } from '@/__tests__/support/looks'
import TokensPage from '@/app/admin/tokens/page'

import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the sortable headers and the bulk actions, which are client components on the page.
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/config/public', () => ({ CONFIG: { PERSONAL_ACCESS_TOKENS: { ENABLED: true } } }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
vi.mock('@/components/app-admin/RevokeTokenButton', () => ({
  RevokeTokenButton: ({ id }: { id: string }) => <button type="button">revoke {id}</button>,
}))
const me = vi.fn()
const staffPersonalAccessTokens = vi.fn()
const user = vi.fn(async () => ({ data: { id: 'u2', email: 'bob@x.test', first_name: 'Bob', last_name: 'B' } }))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, staffPersonalAccessTokens, user }) }))

const page = (asked: Record<string, string | string[]> = {}) => TokensPage({ searchParams: Promise.resolve(asked) })
const specs = () => JSON.parse(screen.getByTestId('filters').textContent!)
const ORDERING = {
  name: 'ordering',
  fields: ['created_at', 'expires_at', 'last_used_at'],
  kind: 'ordering',
}

describe('TokensPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: ['users:manage:user'] } })
    staffPersonalAccessTokens.mockResolvedValue({
      data: {
        total_pages: 1,
        results: [
          {
            id: 't1',
            user: 'u2',
            owner: 'bob@x.test',
            name: 'ci',
            scopes: ['users:manage:user', 'groups:read'],
            expires_at: '2027-01-02T00:00:00Z',
            last_used_at: '2026-12-01T00:00:00Z',
          },
          { id: 't2', user: 'u3', owner: 'cy@x.test', name: 'cli', scopes: [], expires_at: null, last_used_at: null },
        ],
      },
    })
  })

  it("lists everybody's tokens with whose they are, and offers to revoke each to whoever manages accounts", async () => {
    render(await page())
    expect(looks()).toMatchInlineSnapshot(`
      [
        " |  |  | ",
        "Owner |  |  | font-medium hover:underline",
        "Name |  |  | hover:underline",
        "Scopes |  | text-muted-foreground | ",
        "Expires (sorts) |  |  | ",
        "Last used (sorts) |  |  | ",
        " |  | text-right | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tokens')
    expect(screen.getByTestId('description').textContent).toBe("Everybody's personal access tokens, newest first.")
    expect(screen.getByRole('region', { name: 'Tokens' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      '',
      'Owner',
      'Name',
      'Scopes',
      'Expires',
      'Last used',
      '',
    ])
    expect(screen.getByRole('checkbox', { name: 'Pick every row on this page' })).toBeTruthy()
    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['', 'bob@x.test', 'ci', '2 scopes', 'Jan 2, 2027', 'Dec 1, 2026', 'revoke t1'],
      ['', 'cy@x.test', 'cli', 'Reads only what needs no permission', 'Never', 'Never', 'revoke t2'],
    ])
    // Each row may be picked for revoking several at once.
    expect(screen.getByRole('checkbox', { name: 'Pick ci' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'bob@x.test' }).getAttribute('href')).toBe('/people/u2')
    // Each opens its own page, which names every scope.
    expect(screen.getByRole('link', { name: 'ci' }).getAttribute('href')).toBe('/tokens/t1')
    expect(screen.getByText('pages 1')).toBeTruthy()
    expect(screen.queryByRole('toolbar')).toBeNull()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick cli' }))

    expect((screen.getByRole('checkbox', { name: 'Pick cli' }) as HTMLInputElement).checked).toBe(true)
    expect(within(screen.getByRole('toolbar')).getByText('1 picked')).toBeTruthy()
    expect(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Revoke' })).toBeTruthy()
  })

  it('shows staff the tokens without a way to revoke them', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Owner',
      'Name',
      'Scopes',
      'Expires',
      'Last used',
    ])
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByText(/^revoke/)).toBeNull()
  })

  it('says so when there are none, or the backend answers nothing', async () => {
    staffPersonalAccessTokens.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText('Nobody has a token.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })

  it('narrows to one owner, a search and a sorting from the address bar, naming the owner picked', async () => {
    render(await page({ user: 'u2', search: ' ci ', ordering: '-last_used_at' }))

    expect(user).toHaveBeenCalledWith('u2')
    expect(staffPersonalAccessTokens).toHaveBeenCalledWith({
      user: 'u2',
      search: 'ci',
      ordering: '-last_used_at',
      page: 1,
      page_size: 25,
    })
    expect(specs()).toEqual([
      {
        name: 'search',
        label: 'Search',
        placeholder: "Token name or owner's email",
        kind: 'search',
      },
      {
        name: 'user',
        label: 'Owner',
        anyLabel: 'Anyone',
        source: 'people',
        valueLabel: 'Bob B',
        kind: 'remote',
      },
      ORDERING,
    ])
  })

  it.each([
    ['empty', ''],
    ['repeated', ['u2', 'u3']],
  ])('reads no owner for a picked id that is %s, and names nobody', async (_case, picked) => {
    render(await page({ user: picked }))

    expect(user).not.toHaveBeenCalled()
    expect(specs()[1].valueLabel).toBeUndefined()
  })

  it('says nothing matched where the address bar narrows to none', async () => {
    staffPersonalAccessTokens.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ search: 'nope' }))

    expect(screen.getByText('No token matches.')).toBeTruthy()
    expect(user).not.toHaveBeenCalled()
  })

  it('is not found for somebody who may not see them', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
