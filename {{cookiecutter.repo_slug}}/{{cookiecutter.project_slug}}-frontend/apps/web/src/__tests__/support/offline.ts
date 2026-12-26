import { type DeviceCopy, type DeviceTables, openDeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { createMemoryAdapter } from '@isikk/core/sync'
import { vi } from 'vitest'

export const ME = {
  id: 'u1',
  first_name: 'Jane',
  last_name: 'Doe',
  username: 'jane',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
} as unknown as DeviceTables['profile']

export const NEWS = [
  { id: 'n1', user: 'u1', message: 'Older', read_at: null, created_at: '2026-01-02T12:00:00Z' },
  { id: 'n2', user: 'u1', message: 'Newer', read_at: '2026-01-04T12:00:00Z', created_at: '2026-01-03T12:00:00Z' },
] as unknown as DeviceTables['inbox'][]

type Pushed = { key: string; model: string; id: string; body: Record<string, unknown> }
type Result = { status: number } & Record<string, unknown>

/** A copy in memory, filled from a server that answers as the API does. `on.line` cuts it off, `settle` says what
 *  becomes of each change sent, and `answers` holds what every other request gets. */
export async function deviceCopy({
  inbox = NEWS,
  profile = [ME],
  settle = ({ body }: Pushed): Result => ({ status: 200, etag: '"2"', data: { ...ME, ...body } }),
  line = true,
  answers = 200,
}: {
  inbox?: DeviceTables['inbox'][]
  profile?: DeviceTables['profile'][]
  settle?: (entry: Pushed) => Result
  line?: boolean
  answers?: number
} = {}) {
  const on = { line, answers, patch: () => new Response('{}', { status: 200 }) }
  const sent: Pushed[] = []
  /** Staff's edits, which go to their own routes. */
  const patched: { path: string; body: unknown; version: string | null }[] = []
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!on.line) throw new TypeError('Failed to fetch')
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    if (on.answers !== 200) return json({}, on.answers)
    const { pathname } = new URL(input instanceof Request ? input.url : String(input))
    if ((init?.method ?? (input as Request).method) === 'PATCH') {
      const request = new Request(input, init)
      patched.push({ path: pathname, body: await request.json(), version: request.headers.get('If-Match') })
      return on.patch()
    }
    if (/capabilities\/?$/.test(pathname))
      return json({ protocol: 1, push: { backend: 'views', max_entries: 50, max_bytes: null } })
    if (/push\/?$/.test(pathname)) {
      const { entries } = JSON.parse(String(init?.body)) as { entries: Pushed[] }
      sent.push(...entries)
      return json({ results: entries.map((entry) => ({ key: entry.key, ...settle(entry) })) })
    }
    const rows = [
      ...inbox.map((data) => ({ op: 'upsert', model: 'inbox', id: data.id, etag: '"1"', data })),
      ...profile.map((data) => ({ op: 'upsert', model: 'profile', id: data.id, etag: '"1"', data })),
    ]
    const snapshot = { scope: null, model: null }
    const first = !new URL(String(input instanceof Request ? input.url : input)).searchParams.get('cursor')
    return json({
      changes: first ? [{ op: 'snapshot_begin', ...snapshot }, ...rows, { op: 'snapshot_end', ...snapshot }] : [],
      cursor: 'c1',
      has_more: false,
    })
  })
  const copy: DeviceCopy = await openDeviceCopy({
    adapter: createMemoryAdapter(),
    user: ME.id,
    baseUrl: 'http://api.example.test',
    fetch: fetch as typeof globalThis.fetch,
  })
  return { copy, on, sent, patched, fetch }
}

/** The same, already filled, then cut off: a device that has lost its internet. */
export async function offlineCopy(options: Parameters<typeof deviceCopy>[0] = {}) {
  const device = await deviceCopy(options)
  await device.copy.sync()
  device.on.line = false
  return device
}
