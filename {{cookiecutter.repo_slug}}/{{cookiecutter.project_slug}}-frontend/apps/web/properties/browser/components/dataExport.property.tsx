import { ExportDataButton } from '@/components/app-admin/ExportDataButton'
import { DataExport, LOOK_AGAIN_MS } from '@/components/app-auth/DataExport'

import type { Translate } from '@/i18n/config'
import { mayExportFor } from '@/lib/access'
import { standingOf } from '@/lib/dataExport'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'test-project.test' } }))

type Export = ApiType<'DataExport'>
type Standing = ApiType<'OwnDataExports'>

const STATUSES: Export['status'][] = ['queued', 'building', 'ready', 'failed', 'expired']
const when = fc
  .date({ min: new Date('2026-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString())
const copy = (statuses: Export['status'][]) =>
  fc
    .record({ id: fc.uuid(), status: fc.constantFrom(...statuses), by_staff: fc.boolean(), created_at: when })
    .chain((drawn) =>
      when.map((at) => ({
        ...drawn,
        ready_at: drawn.status === 'ready' ? at : null,
        expires_at: drawn.status === 'ready' ? at : null,
      }))
    )
const standing: fc.Arbitrary<Standing> = fc.record({
  enabled: fc.boolean(),
  keep_days: fc.integer({ min: 1, max: 90 }),
  next_at: fc.option(when, { nil: null }),
  // One that ran out is never among them.
  exports: fc.uniqueArray(copy(STATUSES.slice(0, 4)), { selector: (each) => each.id, maxLength: 4 }),
})

const at = '2026-12-01T10:00:00.000Z'
const one = (status: Export['status'], byStaff: boolean): Export => ({
  id: 'e1',
  status,
  by_staff: byStaff,
  created_at: at,
  ready_at: status === 'ready' ? at : null,
  expires_at: status === 'ready' ? at : null,
})
const on = (days: number, exports: Export[] = []): Standing => ({
  enabled: true,
  keep_days: days,
  next_at: null,
  exports,
})
const answering = (status: number, headers = {}) =>
  vi.fn(async () => new Response('{}', { status, headers: { 'Content-Type': 'application/json', ...headers } }))
const buttons = () => screen.queryAllByRole('button').map((button) => button.textContent)

describe('a copy of your own data', () => {
  test.prop([standing], {
    examples: [
      [{ enabled: true, keep_days: 1, next_at: null, exports: [one('queued', false)] }],
      [
        {
          enabled: true,
          keep_days: 2,
          next_at: at,
          exports: [one('ready', true), { ...one('failed', false), id: 'e2' }],
        },
      ],
      [{ enabled: false, keep_days: 2, next_at: at, exports: [one('ready', true)] }],
      [{ enabled: true, keep_days: 2, next_at: null, exports: [] }],
    ],
  })('offers asking only when it would be let, and each ready one to download', (drawn) => {
    freshDom()
    vi.useFakeTimers()
    navigation.refresh.mockClear()
    const view = render(<DataExport standing={drawn} />)
    const preparing = drawn.exports.some(({ status }) => status === 'queued' || status === 'building')
    const ready = drawn.exports.filter(({ status }) => status === 'ready').length

    expect(buttons().filter((name) => name === 'Download')).toHaveLength(ready)
    expect(buttons().includes('Ask for a copy')).toBe(drawn.enabled)
    if (drawn.enabled)
      expect(screen.getByRole('button', { name: 'Ask for a copy' })).toHaveProperty(
        'disabled',
        preparing || drawn.next_at !== null
      )
    expect(screen.queryByText(/^You can ask for the next one from/) !== null).toBe(
      drawn.enabled && drawn.next_at !== null && !preparing
    )
    expect(screen.queryAllByText(/^Prepared for you by staff/)).toHaveLength(
      drawn.exports.filter((each) => each.by_staff).length
    )
    expect(screen.queryAllByText(/^This one couldn't be made/)).toHaveLength(
      drawn.exports.filter(({ status }) => status === 'failed').length
    )
    act(() => vi.advanceTimersByTime(LOOK_AGAIN_MS))
    expect(navigation.refresh).toHaveBeenCalledTimes(preparing ? 1 : 0)
    view.unmount()
    vi.useRealTimers()
  })

  for (const status of [202, 409, 500])
    test.prop([fc.integer({ min: 1, max: 90 })], { numRuns: 3 })(
      `asks once, then reads the page again unless it failed: ${status}`,
      async (days) => {
        freshDom()
        navigation.refresh.mockClear()
        toast.error.mockClear()
        const sent = answering(status)
        vi.stubGlobal('fetch', sent)
        render(<DataExport standing={on(days)} />)

        fireEvent.click(screen.getByRole('button', { name: 'Ask for a copy' }))

        await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce())
        const [request] = calls(sent)[0] as [Request]
        expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/users/me/data-export/'])
        await vi.waitFor(() =>
          expect(screen.getByRole('button', { name: 'Ask for a copy' })).toHaveProperty('disabled', false)
        )
        expect(navigation.refresh).toHaveBeenCalledTimes(status === 500 ? 0 : 1)
        expect(toast.error).toHaveBeenCalledTimes(status === 500 ? 1 : 0)
        vi.unstubAllGlobals()
      }
    )

  test.prop([fc.uuid()], { numRuns: 3 })('downloads the one pressed, from the API', (id) => {
    freshDom()
    const location = { href: '', origin: 'http://test-project.test', pathname: '/profile/details', search: '' }
    vi.stubGlobal('location', location)
    const ready = { ...one('ready', false), id }
    render(<DataExport standing={on(7, [ready])} />)

    fireEvent.click(screen.getByRole('button', { name: 'Download' }))

    expect(location.href).toBe(`http://api.test-project.test/v0/users/me/data-export/${id}/download/`)
    vi.unstubAllGlobals()
  })
})

describe("a copy of somebody's data, for them", () => {
  for (const status of [202, 409, 500])
    test.prop([fc.uuid()], { numRuns: 3 })(`is asked for by name, and the answer said: ${status}`, async (id) => {
      freshDom()
      navigation.refresh.mockClear()
      toast.error.mockClear()
      toast.success.mockClear()
      const sent = answering(status)
      vi.stubGlobal('fetch', sent)
      const person = { id, name: 'Bob' }
      render(<ExportDataButton person={person} />)

      fireEvent.click(screen.getByRole('button', { name: 'Prepare their data' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Prepare it' }))

      await vi.waitFor(() => expect(toast.error.mock.calls.length + toast.success.mock.calls.length).toBe(1))
      const [request] = calls(sent)[0] as [Request]
      expect([request.method, new URL(request.url).pathname]).toEqual(['POST', `/v0/users/${id}/data-export/`])
      expect(toast.success).toHaveBeenCalledTimes(status === 202 ? 1 : 0)
      expect(navigation.refresh).toHaveBeenCalledTimes(status === 202 ? 1 : 0)
      vi.unstubAllGlobals()
    })

  test.prop([fc.option(copy(STATUSES), { nil: null })], {
    examples: [[null], ...STATUSES.map((status) => [one(status, true)] as [Export])],
  })('stands in one line of its own for each way it can', (latest) => {
    const t = ((key: string) => key) as unknown as Translate
    const said: Record<Export['status'], string> = {
      queued: 'auth:personExportPreparing',
      building: 'auth:personExportPreparing',
      ready: 'auth:personExportReady',
      failed: 'auth:personExportFailed',
      expired: 'auth:personExportExpired',
    }

    expect(standingOf(latest, t, new Intl.DateTimeFormat('en'))).toBe(
      latest ? said[latest.status] : 'auth:personExportNone'
    )
  })

  test.prop([fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean()], {
    examples: [
      [true, false, false, true],
      [false, true, false, true],
      [false, false, false, true],
      [true, true, true, true],
      [true, true, false, false],
    ],
  })('is offered exactly where the backend would prepare it', (superuser, holds, themselves, active) => {
    const me = { id: 'u1', is_superuser: superuser, permissions: holds ? ['users:export:user'] : [] }
    const person = { id: themselves ? 'u1' : 'u2', is_active: active }

    expect(mayExportFor(me as never, person as never)).toBe((superuser || holds) && !themselves && active)
  })
})
