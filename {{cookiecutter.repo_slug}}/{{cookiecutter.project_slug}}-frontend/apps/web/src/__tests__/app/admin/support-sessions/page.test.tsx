import { looks } from '@/__tests__/support/looks'
import SupportSessionsPage from '@/app/admin/support-sessions/page'

import { render, screen, within } from '@testing-library/react'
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
vi.mock('@/config/public', () => ({ CONFIG: { IMPERSONATION: { ENABLED: true } } }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
const me = vi.fn()
const everySupportSession = vi.fn()
const user = vi.fn(async (id: string) => ({ data: { id, email: `${id}@x.test` } }))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, everySupportSession, user }) }))

const page = (asked: Record<string, string> = {}) => SupportSessionsPage({ searchParams: Promise.resolve(asked) })

describe('SupportSessionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    everySupportSession.mockResolvedValue({
      data: {
        total_pages: 1,
        results: [
          {
            id: 's1',
            user: 'u2',
            person: 'bob@x.test',
            impersonator_label: 'Sam',
            created_at: '2026-12-01T09:00:00Z',
            ended_at: '2026-12-01T09:30:00Z',
          },
          {
            id: 's2',
            user: 'u3',
            person: 'cy@x.test',
            impersonator_label: 'Sam',
            created_at: '2026-12-02T09:00:00Z',
            ended_at: null,
          },
        ],
      },
    })
  })

  it('lists each time support signed in as somebody, as whom and by whom, and whether it is still going', async () => {
    render(await page())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Person |  |  | font-medium hover:underline",
        "By |  |  | ",
        "Started |  |  | hover:underline",
        "Ended |  |  | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Support sessions')
    expect(screen.getByTestId('description').textContent).toBe(
      'Every time support signed in as somebody, newest first.'
    )
    expect(screen.getByRole('region', { name: 'Support sessions' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Person',
      'By',
      'Started',
      'Ended',
    ])
    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['bob@x.test', 'Sam', 'Dec 1, 2026, 9:00 AM', 'Dec 1, 2026, 9:30 AM'],
      ['cy@x.test', 'Sam', 'Dec 2, 2026, 9:00 AM', 'Still going'],
    ])
    expect(user).not.toHaveBeenCalled()
    expect(screen.getByText('pages 1')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'bob@x.test' }).getAttribute('href')).toBe('/people/u2')
    expect(screen.getByRole('link', { name: 'Dec 1, 2026, 9:00 AM' }).getAttribute('href')).toBe('/support-sessions/s1')
  })

  it('says so when support never signed in as anybody', async () => {
    everySupportSession.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText("Support hasn't signed in as anybody.")).toBeTruthy()
  })

  it('narrows to the person and to who from support, naming each picked', async () => {
    render(await page({ user: 'u2', impersonator: 'u9' }))

    expect(everySupportSession).toHaveBeenCalledWith({ user: 'u2', impersonator: 'u9', page: 1, page_size: 25 })
    // Each picked id is read once, for the name its picker shows.
    expect(user.mock.calls).toEqual([['u2'], ['u9']])
    expect(JSON.parse(screen.getByTestId('filters').textContent!)).toEqual([
      {
        name: 'user',
        label: 'Person',
        anyLabel: 'Anyone',
        source: 'people',
        valueLabel: 'u2@x.test',
        kind: 'remote',
      },
      {
        name: 'impersonator',
        label: 'By',
        anyLabel: 'Anyone',
        source: 'people',
        valueLabel: 'u9@x.test',
        kind: 'remote',
      },
    ])
  })

  it('reads nobody for a picked id that is empty or repeated, and names nobody in the filters', async () => {
    everySupportSession.mockResolvedValue({ data: undefined })

    render(await SupportSessionsPage({ searchParams: Promise.resolve({ user: '', impersonator: ['u2', 'u9'] }) }))

    expect(user).not.toHaveBeenCalled()
    expect(screen.getByText('pages 0')).toBeTruthy()
    const specs = JSON.parse(screen.getByTestId('filters').textContent!)
    expect(specs.map((spec: { valueLabel?: string }) => spec.valueLabel)).toEqual([undefined, undefined])
  })

  it('says nothing matched where the address bar narrows to none', async () => {
    everySupportSession.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ user: 'u2' }))

    expect(screen.getByText('No support session matches.')).toBeTruthy()
  })

  it('is not found for somebody not staff', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
