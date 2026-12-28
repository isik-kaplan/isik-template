import { bulkActsOffered, looks } from '@/__tests__/support/looks'
import WebhookPage from '@/app/admin/webhooks/[id]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the bulk actions, a client component on the page.
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/config/public', () => ({ CONFIG: { WEBHOOKS: { ENABLED: true } } }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({
    specs,
  }: {
    specs: { name: string; label: string; anyLabel: string; options: { label: string }[] }[]
  }) => (
    <p>
      filters{' '}
      {specs
        .map(
          (spec) =>
            `${spec.name}(${spec.label}|${spec.anyLabel ?? ''})=${(spec.options ?? []).map((o) => o.label).join('/')}`
        )
        .join(' ')}
    </p>
  ),
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
vi.mock('@/components/app-webhooks/UnparkEndpointButton', () => ({
  UnparkEndpointButton: ({ id }: { id: string }) => <button type="button">unpark {id}</button>,
}))
vi.mock('@/components/app-webhooks/RetryDeliveryButton', () => ({
  RetryDeliveryButton: ({ id }: { id: string }) => <button type="button">retry {id}</button>,
}))
const me = vi.fn()
const staffWebhookEndpoint = vi.fn()
const staffWebhookDeliveries = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, staffWebhookEndpoint, staffWebhookDeliveries }) }))

// Whoever may unpark and retry, and staff who only look.
{%- if cookiecutter.webhooks == "users" %}
const TENDING = { is_staff: true, is_superuser: true, permissions: [] }
{%- else %}
const TENDING = { is_staff: false, is_superuser: false, permissions: ['notifications:manage:webhook_endpoint'] }
{%- endif %}
const LOOKING = { is_staff: true, is_superuser: false, permissions: [] }

const ENDPOINT = {
  id: 'e1',
  url: 'https://a.test/hook',
  is_active: true,
  kinds: [{ kind: 'token_created', variant: null }],
  inert_kinds: [],
  consecutive_failures: 5,
  webhook_version: 1,
  parked_at: '2026-12-02T10:00:00Z',
{%- if cookiecutter.webhooks == "users" %}
  owner: 'u2',
  owner_email: 'bob@x.test',
{%- endif %}
  standing: 'parked',
  last_delivery_at: '2026-12-01T10:00:00Z',
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-01T10:00:00Z',
}
const ATTEMPT = { attempt_no: 1, status_code: 500, succeeded: false, error: 'Server error', duration_ms: 12 }
const delivery = (fields: object) => ({
  id: 'd1',
  kind: 'token_created',
  variant: '',
  channel: 'webhook',
  target_key: 'endpoint:e1',
  state: 'abandoned',
  attempt_count: 2,
  next_attempt_at: '2026-12-01T10:00:00Z',
  sent_at: null,
  created_at: '2026-12-01T10:00:00Z',
  endpoint: 'e1',
  attempts: [ATTEMPT, { attempt_no: 2, status_code: null, succeeded: false, error: '', duration_ms: 30000 }],
  ...fields,
})
const page = (asked: Record<string, string> = {}) =>
  WebhookPage({ params: Promise.resolve({ id: 'e1' }), searchParams: Promise.resolve(asked) })
// A detail row: its label, then what it holds.
const detail = (label: string) => screen.getByText(label).parentElement?.textContent

describe('WebhookPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: TENDING })
    staffWebhookEndpoint.mockResolvedValue({ data: ENDPOINT })
    staffWebhookDeliveries.mockResolvedValue({
      data: {
        total_pages: 3,
        results: [
          delivery({}),
          delivery({ id: 'd2', state: 'sent', attempts: [{ ...ATTEMPT, status_code: 200, error: '' }] }),
        ],
      },
    })
  })

  it('shows the endpoint, and its deliveries newest first with each try, filtered and paged as asked', async () => {
    render(await page({ state: 'abandoned', page: '2' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        " |  |  | ",
        "Kind |  | font-mono text-2xs | ",
        "State |  |  | ",
        "Attempts |  | whitespace-normal | ",
        "Created |  |  | ",
        " |  | text-right | ",
      ]
    `)
    expect(bulkActsOffered()).toMatchInlineSnapshot(`
      [
        "Retry",
      ]
    `)

    expect(staffWebhookDeliveries).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: 'e1', state: 'abandoned', page: 2 })
    )
    expect(screen.getByRole('heading', { name: 'https://a.test/hook' })).toBeTruthy()
    expect(screen.getByText('Parked')).toBeTruthy()
    expect(detail('Webhook version')).toBe('Webhook version1')
    expect(screen.getByRole('link', { name: 'Webhooks' }).getAttribute('href')).toBe('/webhooks')
    expect(screen.getByText('filters state(State|Any state)=Pending/Sending/Sent/Given up')).toBeTruthy()
    const deliveries = screen.getByRole('region', { name: 'Deliveries' })
    expect(
      within(deliveries)
        .getAllByRole('columnheader')
        .map((header) => header.textContent)
    ).toEqual(['', 'Kind', 'State', 'Attempts', 'Created', ''])
    // Only a delivery given up on is sent again, so only those are picked.
    expect(
      within(deliveries)
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('aria-label'))
    ).toEqual(['Pick every row on this page', 'Pick token_created'])
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).queryByRole('checkbox') !== null)).toEqual([true, false])
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          // After the box that picks the row.
          .slice(1)
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      [
        'token_created',
        'Given up',
        '2 attempts#1: 500 in 12 ms - Server error#2: no answer in 30000 ms',
        'Dec 1, 2026, 10:00 AM',
        'retry d1',
      ],
      ['token_created', 'Sent', '1 attempt#1: 200 in 12 ms', 'Dec 1, 2026, 10:00 AM', ''],
    ])
    expect(screen.getByRole('button', { name: 'unpark e1' })).toBeTruthy()
    expect(screen.getByText('pages 3')).toBeTruthy()
    const details = [{% if cookiecutter.webhooks == "users" %}'Owner', {% endif %}'Kinds', 'Failures in a row', 'Parked since', 'Last delivery', 'Registered']
    expect(details.map(detail)).toEqual([
{%- if cookiecutter.webhooks == "users" %}
      'Ownerbob@x.test',
{%- endif %}
      'Kindstoken_created',
      'Failures in a row5',
      'Parked sinceDec 2, 2026, 10:00 AM',
      'Last deliveryDec 1, 2026, 10:00 AM',
      'RegisteredNov 1, 2026, 10:00 AM',
    ])
{%- if cookiecutter.webhooks == "users" %}
    expect(screen.getByRole('link', { name: 'bob@x.test' }).getAttribute('href')).toBe('/people/u2')
{%- endif %}
  })

  it('names every kind it is sent', async () => {
    staffWebhookEndpoint.mockResolvedValue({
      data: {
        ...ENDPOINT,
        kinds: [
          { kind: 'token_created', variant: null },
          { kind: 'token_revoked', variant: 'ci' },
        ],
      },
    })

    render(await page())

    expect(detail('Kinds')).toBe('Kindstoken_created · token_revoked:ci')
  })

  it('offers no unparking for an endpoint that is not parked, and says what it has not got', async () => {
    staffWebhookEndpoint.mockResolvedValue({
      data: { ...ENDPOINT, standing: 'active', parked_at: null, last_delivery_at: null, kinds: [] },
    })

    render(await page())

    expect(screen.queryByText(/^unpark/)).toBeNull()
    expect(screen.getByText('Not parked')).toBeTruthy()
    expect(screen.getByText('Never')).toBeTruthy()
    expect(screen.getByText('None')).toBeTruthy()
  })

  it('shows staff who only look neither unparking nor retrying', async () => {
    me.mockResolvedValue({ data: LOOKING })

    render(await page())

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Kind',
      'State',
      'Attempts',
      'Created',
    ])
    expect(screen.queryByText(/^unpark|^retry/)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('says nothing was sent yet, or that nothing matched what was asked', async () => {
    staffWebhookDeliveries.mockResolvedValue({ data: undefined })

    render(await page())
    expect(screen.getByText('Nothing was sent to it yet.')).toBeTruthy()

    render(await page({ state: 'sent' }))
    expect(screen.getByText('No delivery matches.')).toBeTruthy()
  })

  it('is not found for somebody who may not see it, or an endpoint that is gone', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: TENDING })
    staffWebhookEndpoint.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
