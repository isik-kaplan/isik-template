import StoreEventPage from '@/app/admin/store-events/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const CONFIG = vi.hoisted(() => ({ BILLING: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))
vi.mock('@/components/app-admin/RetryStoreEventButton', () => ({
  RetryStoreEventButton: ({ id }: { id: string }) => <button type="button">retry {id}</button>,
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
const me = vi.fn()
const storeEvent = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, storeEvent }) }))

const SEES = { is_staff: true, is_superuser: false, permissions: ['billing:view:store_event'] }
const RETRIES = { ...SEES, permissions: [...SEES.permissions, 'billing:retry:store_event'] }
const FAILED = {
  id: 's1',
  source: 'revenuecat',
  event_type: 'RENEWAL',
  event_type_label: 'Renewal',
  outcome: 'failed',
  person: 'u2',
  person_label: 'Bob B',
  received_at: '2026-12-01T09:30:00Z',
  event_id: 'e-1',
  attempt_count: 5,
  next_attempt_at: '2026-12-01T11:00:00Z',
  processed_at: '2026-12-01T10:00:00Z',
  last_error: 'No such product.',
  payload: { event: { id: 'e-1', purchase_token: '[redacted]' } },
}
const page = () => StoreEventPage({ params: Promise.resolve({ id: 's1' }) })
const fields = () =>
  Object.fromEntries(
    [...document.querySelectorAll('.divide-y > div')].map((each) => [
      each.children[0].textContent,
      each.children[1].textContent,
    ])
  )
const blocks = () => [...document.querySelectorAll('pre')].map((block) => block.textContent)

describe('StoreEventPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    CONFIG.BILLING.ENABLED = true
    me.mockResolvedValue({ data: RETRIES })
    storeEvent.mockResolvedValue({ data: FAILED })
  })

  it('says of a failed event why, about whom, after how many tries and what was sent, with a way to retry it', async () => {
    render(await page())

    expect(storeEvent).toHaveBeenCalledWith('s1')
    // A long line breaks and a long payload scrolls, instead of widening the page.
    for (const block of document.querySelectorAll('pre'))
      expect(block.className.split(' ')).toEqual(expect.arrayContaining(['overflow-auto', 'whitespace-pre-wrap']))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Renewal')
    expect(screen.getByRole('link', { name: 'Back to store events' }).getAttribute('href')).toBe('/store-events')
    expect(screen.getByText('Failed')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'retry s1' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Last error',
      'What the store sent',
    ])
    expect(blocks()).toEqual(['No such product.', JSON.stringify(FAILED.payload, null, 2)])
    expect(fields()).toEqual({
      Received: 'Dec 1, 2026, 9:30 AM',
      Source: 'revenuecat',
      Person: 'Bob B',
      Attempts: '5',
      Finished: 'Dec 1, 2026, 10:00 AM',
      'Event id': 'e-1',
    })
    expect(screen.getByRole('link', { name: 'Bob B' }).getAttribute('href')).toBe('/people/u2')
  })

  it('says of a waiting one when it is next tried, and leaves out what it has not got', async () => {
    const nothing = {
      person: null,
      person_label: null,
      event_id: null,
      event_type: '',
      event_type_label: '',
      processed_at: null,
      last_error: '',
    }
    storeEvent.mockResolvedValue({ data: { ...FAILED, ...nothing, outcome: 'waiting', attempt_count: 0 } })

    render(await page())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Store event')
    expect(fields()).toEqual({
      Received: 'Dec 1, 2026, 9:30 AM',
      Source: 'revenuecat',
      Person: 'Nobody known',
      Attempts: '0',
      'Next attempt': 'Dec 1, 2026, 11:00 AM',
    })
    expect(blocks()).toHaveLength(1)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers no retry to whoever may only see it', async () => {
    me.mockResolvedValue({ data: SEES })

    render(await page())

    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['nobody', undefined, FAILED, true],
    ['staff without the permission', { ...SEES, permissions: [] }, FAILED, true],
    ['an event that is gone', RETRIES, undefined, true],
    ['anybody while billing is off', { ...RETRIES, is_superuser: true }, FAILED, false],
  ])('is not found for %s', async (_case, asker, event, on) => {
    CONFIG.BILLING.ENABLED = on
    me.mockResolvedValue({ data: asker })
    storeEvent.mockResolvedValue({ data: event })

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
