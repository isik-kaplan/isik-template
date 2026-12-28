import { looks } from '@/__tests__/support/looks'
import StoreEventsPage from '@/app/admin/store-events/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the sortable header, a client component on the list.
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
const CONFIG = vi.hoisted(() => ({ BILLING: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))
vi.mock('@/components/app-admin/RetryStoreEventButton', () => ({
  RetryStoreEventButton: ({ id }: { id: string }) => <button type="button">retry {id}</button>,
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
const me = vi.fn()
const storeEvents = vi.fn()
const storeEventTypes = vi.fn()
const user = vi.fn(async () => ({ data: { id: 'u2', email: 'bob@x.test', first_name: 'Bob', last_name: 'B' } }))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, storeEvents, storeEventTypes, user }) }))

const SEES = { is_staff: true, is_superuser: false, permissions: ['billing:view:store_event'] }
const RETRIES = { ...SEES, permissions: [...SEES.permissions, 'billing:retry:store_event'] }
const row = (id: string, outcome: string, person: string | null) => ({
  id,
  source: 'revenuecat',
  event_type: 'RENEWAL',
  event_type_label: 'Renewal',
  outcome,
  person,
  person_label: person && 'Bob B',
  received_at: '2026-12-01T09:30:00Z',
})
const page = (asked: Record<string, string | string[]> = {}) =>
  StoreEventsPage({ searchParams: Promise.resolve(asked) })
const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent)
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((each) =>
      within(each)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    )
const WHEN = 'Dec 1, 2026, 9:30 AM'

describe('StoreEventsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    CONFIG.BILLING.ENABLED = true
    me.mockResolvedValue({ data: RETRIES })
    storeEventTypes.mockResolvedValue({ data: [{ name: 'TRANSFER', label: 'Transfer to another account' }] })
    storeEvents.mockResolvedValue({
      data: {
        total_pages: 3,
        results: [row('s1', 'failed', 'u2'), row('s2', 'waiting', null), row('s3', 'handled', null)],
      },
    })
  })

  it('lists what each event told, about whom and what became of it, and offers to retry only the failed', async () => {
    render(await page())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Received (sorts) |  |  | font-medium hover:underline",
        "Source |  |  | ",
        "Type |  |  | ",
        "Person |  |  | hover:underline",
        "Outcome |  |  | text-xs font-medium whitespace-nowrap text-white",
        " |  | text-right | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Store events')
    expect(screen.getByTestId('description').textContent).toBe(
      "What the stores sent about people's purchases, newest first."
    )
    expect(screen.getByRole('region', { name: 'Store events' })).toBeTruthy()
    expect(headers()).toEqual(['Received', 'Source', 'Type', 'Person', 'Outcome', ''])
    expect(rows()).toEqual([
      [WHEN, 'revenuecat', 'Renewal', 'Bob B', 'Failed', 'retry s1'],
      [WHEN, 'revenuecat', 'Renewal', 'Nobody known', 'Waiting', ''],
      [WHEN, 'revenuecat', 'Renewal', 'Nobody known', 'Handled', ''],
    ])
    expect(screen.getAllByRole('link', { name: WHEN }).map((link) => link.getAttribute('href'))).toEqual([
      '/store-events/s1',
      '/store-events/s2',
      '/store-events/s3',
    ])
    expect(screen.getByRole('link', { name: 'Bob B' }).getAttribute('href')).toBe('/people/u2')
    expect(screen.getByText('pages 3')).toBeTruthy()
  })

  it('offers no retry to whoever may only see them', async () => {
    me.mockResolvedValue({ data: SEES })

    render(await page())

    expect(headers()).toEqual(['Received', 'Source', 'Type', 'Person', 'Outcome'])
    expect(rows()[0]).toEqual([WHEN, 'revenuecat', 'Renewal', 'Bob B', 'Failed'])
    expect(screen.queryByText('retry s1')).toBeNull()
  })

  it('narrows by a search, an outcome, a type and a person from the address bar, naming the person', async () => {
    const asked = { search: 'x', outcome: 'failed', event_type: 'TRANSFER', person: 'u2', ordering: 'received_at' }
    render(await page(asked))

    expect(user).toHaveBeenCalledWith('u2')
    expect(storeEvents).toHaveBeenCalledWith({ ...asked, page: 1, page_size: 25 })
    expect(JSON.parse(screen.getByTestId('filters').textContent!)).toEqual([
      {
        name: 'search',
        label: 'Search',
        placeholder: 'Event type, event or transaction id',
        kind: 'search',
      },
      {
        name: 'outcome',
        label: 'Outcome',
        anyLabel: 'Any outcome',
        options: [
          { value: 'handled', label: 'Handled' },
          { value: 'waiting', label: 'Waiting' },
          { value: 'failed', label: 'Failed' },
        ],
        kind: 'one',
      },
      {
        name: 'event_type',
        label: 'Type',
        anyLabel: 'Any type',
        options: [{ value: 'TRANSFER', label: 'Transfer to another account' }],
        kind: 'one',
      },
      {
        name: 'person',
        label: 'Person',
        anyLabel: 'Anyone',
        source: 'people',
        valueLabel: 'Bob B',
        kind: 'remote',
      },
      {
        name: 'ordering',
        fields: ['received_at'],
        kind: 'ordering',
      },
    ])
  })

  it.each([
    ['empty', ''],
    ['repeated', ['u2', 'u3']],
  ])('reads nobody for a picked id that is %s', async (_case, person) => {
    render(await page({ person }))

    expect(user).not.toHaveBeenCalled()
  })

  it('says so when there are none, none match, or the backend answers nothing', async () => {
    storeEvents.mockResolvedValue({ data: undefined })
    storeEventTypes.mockResolvedValue({ data: undefined })

    const { unmount } = render(await page())
    expect(screen.getByText('No store has sent anything yet.')).toBeTruthy()
    expect(JSON.parse(screen.getByTestId('filters').textContent!)[2].options).toEqual([])
    expect(screen.getByText('pages 0')).toBeTruthy()
    unmount()
    render(await page({ outcome: 'failed' }))
    expect(screen.getByText('No store event matches.')).toBeTruthy()
  })

  it.each([
    ['nobody', undefined, true],
    ['staff without the permission', { ...SEES, permissions: [] }, true],
    ['anybody while billing is off', { ...RETRIES, is_superuser: true }, false],
  ])('is not found for %s', async (_case, data, on) => {
    CONFIG.BILLING.ENABLED = on
    me.mockResolvedValue({ data })

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(storeEvents).not.toHaveBeenCalled()
  })
})
