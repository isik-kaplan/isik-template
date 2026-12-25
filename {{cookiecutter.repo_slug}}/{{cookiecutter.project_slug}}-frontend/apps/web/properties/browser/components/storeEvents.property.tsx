import { RetryStoreEventButton } from '@/components/app-admin/RetryStoreEventButton'

import StoreEventPage from '@/app/admin/store-events/[id]/page'
import StoreEventsPage from '@/app/admin/store-events/page'
import { CONFIG } from '@/config/public'
import { mayRetryStoreEvents, maySeeStoreEvents } from '@/lib/access'

import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const SEE = 'billing:view:store_event'
const RETRY = 'billing:retry:store_event'
const WORDS = { handled: 'Handled', waiting: 'Waiting', failed: 'Failed' }
const when = '2026-12-01T10:00:00Z'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const event = fc.record({
  id: fc.uuid(),
  source: fc.constant('revenuecat'),
  event_type: fc.constant('RENEWAL'),
  event_type_label: fc.constantFrom('Renewal', ''),
  outcome: fc.constantFrom('handled' as const, 'waiting' as const, 'failed' as const),
  person: fc.option(fc.uuid(), { nil: null }),
  person_label: fc.constant('Bob B'),
  received_at: fc.constant(when),
  event_id: fc.constantFrom('e-1', null),
  attempt_count: fc.nat(9),
  next_attempt_at: fc.constant(when),
  processed_at: fc.constantFrom(when, null),
  last_error: fc.constantFrom('No such product.', ''),
  payload: fc.constant({ event: { id: 'e-1' } }),
})
const FULL = {
  id: '00000000-0000-4000-8000-000000000001',
  source: 'revenuecat',
  event_type: 'RENEWAL',
  event_type_label: 'Renewal',
  outcome: 'failed' as const,
  person: '00000000-0000-4000-8000-000000000002',
  person_label: 'Bob B',
  received_at: when,
  event_id: 'e-1',
  attempt_count: 3,
  next_attempt_at: when,
  processed_at: when,
  last_error: 'No such product.',
  payload: { event: { id: 'e-1' } },
}
const BARE = {
  ...FULL,
  event_type: '',
  event_type_label: '',
  person: null,
  event_id: null,
  processed_at: null,
  last_error: '',
}
const asker = fc.record({ superuser: fc.boolean(), permissions: fc.subarray([SEE, RETRY]), on: fc.boolean() })
const HOLDER = { superuser: false, permissions: [SEE, RETRY], on: true }

async function open(page: (props: never) => unknown, props: object, who: unknown, listed: unknown, one: unknown) {
  freshDom()
  requestHeaders.value = new Headers({ host: 'admin.test-project.test', cookie: 'sessionid=abc' })
  requestCookies.value = { sessionid: 'abc' }
  vi.stubGlobal('fetch', async (input: Request) => {
    const path = new URL(input.url).pathname
    // Anything else is somebody: the asker, or the person picked.
    const types = listed && [{ name: 'RENEWAL', label: 'Renewal' }]
    const body = { '/v0/store-events/': listed, '/v0/store-events/types/': types, '/v0/store-events/x/': one }[path]
    if (path.startsWith('/v0/store-events/') && body === undefined) return json(503, {})
    return json(200, body ?? who)
  })
  try {
    render(<>{(await resolveServerTree((await page(props as never)) as React.ReactNode)) as React.ReactNode}</>)
    return true
  } catch (error) {
    if ((error as Error).message !== 'NEXT_NOT_FOUND') throw error
    return false
  }
}

describe('the store events', () => {
  test.prop(
    [fc.option(fc.uniqueArray(event, { selector: (each) => each.id, maxLength: 3 }), { nil: undefined }), asker],
    {
      examples: [
        [[FULL, { ...BARE, id: '00000000-0000-4000-8000-000000000003', outcome: 'waiting' }], HOLDER],
        [[FULL], { ...HOLDER, permissions: [SEE] }],
        [[FULL], { ...HOLDER, permissions: [] }],
        [[FULL], { superuser: true, permissions: [], on: true }],
        [[FULL], { superuser: true, permissions: [], on: false }],
        [undefined, HOLDER],
      ],
    }
  )(
    'are listed and opened by who may see them while billing is on, a failed one alone offered to who may retry',
    async (events, { superuser, permissions, on }) => {
      CONFIG.BILLING.ENABLED = on
      const who = { id: 'u1', email: 'a@a.aa', is_staff: true, is_superuser: superuser, permissions, language: 'en' }
      const sees = on && (superuser || permissions.includes(SEE))
      const retries = on && (superuser || permissions.includes(RETRY))
      expect([maySeeStoreEvents(who as never), mayRetryStoreEvents(who as never)]).toEqual([sees, retries])
      const buttons = () => screen.queryAllByRole('button', { name: 'Retry' }).length

      const listed = events && { results: events, total_pages: 1 }
      for (const person of [undefined, '', 'u1', ['u1', 'u2']]) {
        const props = { searchParams: Promise.resolve({ person }) }
        expect(await open(StoreEventsPage, props, who, listed, undefined)).toBe(sees)
        if (!sees) continue
        expect(buttons()).toBe(retries ? (events ?? []).filter((each) => each.outcome === 'failed').length : 0)
        expect(screen.queryAllByText('Nobody known')).toHaveLength((events ?? []).filter((each) => !each.person).length)
      }
      for (const each of [...(events ?? []), undefined]) {
        const props = { params: Promise.resolve({ id: 'x' }) }
        expect(await open(StoreEventPage, props, who, undefined, each)).toBe(sees && each !== undefined)
        if (!sees || !each) continue
        expect(screen.getByText(WORDS[each.outcome])).toBeTruthy()
        expect(buttons()).toBe(retries && each.outcome === 'failed' ? 1 : 0)
        expect(screen.queryByText('Last error') !== null).toBe(each.last_error !== '')
        expect(screen.queryByText('Next attempt') !== null).toBe(each.outcome === 'waiting')
        expect(screen.queryByText('Finished') !== null).toBe(each.processed_at !== null)
        expect(screen.queryByText('Event id') !== null).toBe(each.event_id !== null)
        expect(screen.queryByText('Nobody known') !== null).toBe(each.person === null)
        expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(each.event_type_label || 'Store event')
      }
      CONFIG.BILLING.ENABLED = true
    }
  )

  test.prop([fc.uuid(), fc.boolean()], {
    examples: [
      [FULL.id, true],
      [FULL.id, false],
    ],
  })(
    'send nothing until asked twice, then one retry under a key, reading the page again only if it went',
    async (id, works) => {
      freshDom()
      const sent = vi.fn(async () =>
        json(works ? 200 : 400, works ? {} : { detail: 'Not failed.', code: 'not_failed' })
      )
      vi.stubGlobal('fetch', sent)
      render(<RetryStoreEventButton id={id} />)
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
      expect(sent).not.toHaveBeenCalled()
      fireEvent.click(screen.getAllByRole('button', { name: 'Retry' }).at(-1)!)
      await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(1))

      const request = (sent.mock.calls[0] as unknown as [Request])[0]
      expect([request.method, new URL(request.url).pathname]).toEqual(['POST', `/v0/store-events/${id}/retry/`])
      expect(request.headers.get('Idempotency-Key')).toBeTruthy()
      await vi.waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
      expect(navigation.refresh).toHaveBeenCalledTimes(works ? 1 : 0)
    }
  )
})
