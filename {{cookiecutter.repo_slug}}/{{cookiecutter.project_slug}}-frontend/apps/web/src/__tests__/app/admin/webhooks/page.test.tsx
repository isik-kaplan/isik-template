import { looks } from '@/__tests__/support/looks'
import WebhooksPage from '@/app/admin/webhooks/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the sortable headers and the filters, which are client components on the page.
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/config/public', () => ({ CONFIG: { WEBHOOKS: { ENABLED: true } } }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
const me = vi.fn()
const staffWebhookEndpoints = vi.fn()
const BOB = { id: 'u2', username: 'bob', email: 'bob@x.test', first_name: 'Bob', last_name: 'Bee' }
const user = vi.fn(async () => ({ data: BOB }))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, staffWebhookEndpoints, user }) }))

const endpoint = (fields: object) => ({
  id: 'e1',
  url: 'https://a.test/hook',
  is_active: true,
  kinds: [
    { kind: 'token_created', variant: null },
    { kind: 'token_revoked', variant: 'ci' },
  ],
  inert_kinds: [],
  consecutive_failures: 0,
  webhook_version: 1,
  parked_at: null,
{%- if cookiecutter.webhooks == "users" %}
  owner: 'u2',
  owner_email: 'bob@x.test',
{%- endif %}
  standing: 'active',
  last_delivery_at: '2026-12-01T10:00:00Z',
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-01T10:00:00Z',
  ...fields,
})
const page = (asked: Record<string, string | string[]> = {}) => WebhooksPage({ searchParams: Promise.resolve(asked) })
const specs = () => JSON.parse(screen.getByTestId('filters').textContent!)
const cells = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    )

describe('WebhooksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    staffWebhookEndpoints.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          endpoint({}),
          endpoint({
            id: 'e2',
            url: 'https://b.test/hook',
            kinds: undefined,
            standing: 'parked',
            parked_at: '2026-12-02T10:00:00Z',
            last_delivery_at: null,
          }),
          endpoint({ id: 'e3', url: 'https://c.test/hook', kinds: [], is_active: false, standing: 'paused' }),
        ],
      },
    })
  })

  it('lists every endpoint with what it is sent, how it stands and when it was last sent anything', async () => {
    render(await page({ standing: 'active', page: '2' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
{%- if cookiecutter.webhooks == "users" %}
        "Owner |  |  | hover:underline",
{%- endif %}
        "URL (sorts) |  | max-w-80 truncate | font-medium hover:underline",
        "Kinds |  | whitespace-normal text-muted-foreground | ",
        "Standing |  |  | text-xs font-medium whitespace-nowrap text-primary-foreground",
        "Last delivery (sorts) |  |  | ",
      ]
    `)

    expect(staffWebhookEndpoints).toHaveBeenCalledWith(expect.objectContaining({ standing: 'active', page: 2 }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Webhooks')
    expect(screen.getByTestId('description').textContent).toBe('Every webhook endpoint, and what each was sent.')
    expect(screen.getByRole('region', { name: 'Webhooks' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
{%- if cookiecutter.webhooks == "users" %}
      'Owner',
{%- endif %}
      'URL',
      'Kinds',
      'Standing',
      'Last delivery',
    ])
    expect(cells()).toEqual([
{%- if cookiecutter.webhooks == "users" %}
      ['bob@x.test', 'https://a.test/hook', 'token_created · token_revoked:ci', 'Active', 'Dec 1, 2026, 10:00 AM'],
      ['bob@x.test', 'https://b.test/hook', 'None', 'Parked', 'Never'],
      ['bob@x.test', 'https://c.test/hook', 'None', 'Paused', 'Dec 1, 2026, 10:00 AM'],
{%- else %}
      ['https://a.test/hook', 'token_created · token_revoked:ci', 'Active', 'Dec 1, 2026, 10:00 AM'],
      ['https://b.test/hook', 'None', 'Parked', 'Never'],
      ['https://c.test/hook', 'None', 'Paused', 'Dec 1, 2026, 10:00 AM'],
{%- endif %}
    ])
    expect(screen.getByRole('link', { name: 'https://a.test/hook' }).getAttribute('href')).toBe('/webhooks/e1')
{%- if cookiecutter.webhooks == "users" %}
    expect(screen.getAllByRole('link', { name: 'bob@x.test' })[0].getAttribute('href')).toBe('/people/u2')
{%- endif %}
    expect(screen.getByText('pages 2')).toBeTruthy()
  })

  it('filters by a search, the standing{% if cookiecutter.webhooks == "users" %} and the owner{% endif %}, and sorts by URL or last delivery', async () => {
    render(await page({ owner: 'u2' }))

    expect(specs()).toEqual([
      { name: 'search', label: 'Search', placeholder: 'Part of the URL', kind: 'search' },
      {
        name: 'standing',
        label: 'Standing',
        anyLabel: 'Any standing',
        options: [
          { value: 'parked', label: 'Parked' },
          { value: 'active', label: 'Active' },
          { value: 'paused', label: 'Paused' },
        ],
        kind: 'one',
      },
{%- if cookiecutter.webhooks == "users" %}
      {
        name: 'owner',
        label: 'Owner',
        anyLabel: 'Anyone',
        source: 'people',
        valueLabel: 'Bob Bee',
        kind: 'remote',
      },
{%- endif %}
      {
        name: 'ordering',
        fields: ['url', 'last_delivery_at'],
        kind: 'ordering',
      },
    ])
  })
{%- if cookiecutter.webhooks == "users" %}

  it('names the owner the listing is filtered by', async () => {
    render(await page({ owner: 'u2' }))

    expect(user).toHaveBeenCalledWith('u2')
    expect(staffWebhookEndpoints).toHaveBeenCalledWith(expect.objectContaining({ owner: 'u2' }))
  })

  it.each([
    ['empty', ''],
    ['repeated', ['u2', 'u3']],
  ])('reads no owner for a picked id that is %s, and names nobody', async (_case, picked) => {
    render(await page({ owner: picked }))

    expect(user).not.toHaveBeenCalled()
    expect(specs()[2].valueLabel).toBeUndefined()
  })
{%- endif %}

  it('searches for part of the URL, and sorts by when each was last sent anything', async () => {
    render(await page({ search: ' a.test ', ordering: '-last_delivery_at' }))

    expect(staffWebhookEndpoints).toHaveBeenCalledWith({
      search: 'a.test',
      ordering: '-last_delivery_at',
      page: 1,
      page_size: 25,
    })
  })

  it('says there are none, or that none matched what was asked', async () => {
    staffWebhookEndpoints.mockResolvedValue({ data: undefined })

    render(await page())
    expect(screen.getByText('No webhook endpoints yet.')).toBeTruthy()

    render(await page({ standing: 'parked' }))
    expect(screen.getByText('No endpoint matches.')).toBeTruthy()
  })

  it('is not found for somebody who may not see them', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
