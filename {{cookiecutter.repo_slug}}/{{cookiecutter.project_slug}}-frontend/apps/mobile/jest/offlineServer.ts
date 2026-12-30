import { forgetCopy, keepCopy, useDeviceCopy } from '@/lib/offline'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { stored } from './keychain'
import { act, renderHook } from '@testing-library/react-native'

type Sent = { key: string; model: string; id: string; body: Record<string, unknown> }
type Asked = { method: string; path: string; cursor: string | null; headers: Headers; body: { entries: Sent[] } }

export const ITEM = {
  id: 'n1',
  user: 'u1',
  kind: 'token_created',
  title: null as string | null,
  topic: 'security',
  message: 'A token was made',
  read_at: null as string | null,
  created_at: '2026-10-30T00:00:00Z',
}
export const PROFILE = {
  id: 'u1',
  username: 'jane',
  email: 'jane@test.test',
  first_name: 'Jane',
  last_name: 'Doe',
  language: 'en',
}

/** What the server holds and how it answers, set afresh by `startServer`. */
export const server = {
  reachable: true,
  /** Every sync route's own status, when it isn't well. */
  sync: 200,
  me: {} as Record<string, unknown> | undefined,
  rows: {} as Record<string, Record<string, unknown>[]>,
  /** What a pushed change is answered with, but for its key; undefined takes it. */
  refuse: (() => undefined) as (sent: Sent) => Record<string, unknown> | undefined,
  asked: [] as Asked[],
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ETag: '"v1"' } })

function take(sent: Sent) {
  const refused = server.refuse(sent)
  if (refused) return { key: sent.key, ...refused }
  const row = server.rows[sent.model].find(({ id }) => id === sent.id)
  Object.assign(row as object, sent.body)
  return { key: sent.key, status: 200, etag: '"2"', data: { ...row } }
}

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init)
  const url = new URL(request.url)
  const text = await request.text()
  const body = text ? JSON.parse(text) : undefined
  const cursor = url.searchParams.get('cursor')
  server.asked.push({ method: request.method, path: url.pathname, cursor, headers: request.headers, body })
  if (!server.reachable) throw new TypeError('Network request failed')
  if (url.pathname === '/v0/users/me/') return server.me ? json(200, server.me) : json(403, {})
  if (server.sync !== 200) return json(server.sync, {})
  if (url.pathname.endsWith('/capabilities'))
    return json(200, { protocol: 1, push: { backend: 'views', max_entries: 50, max_bytes: null } })
  if (url.pathname.endsWith('/push')) return json(200, { results: body.entries.map(take) })
  if (!url.pathname.endsWith('/changes')) return json(503, {})
  if (cursor) return json(200, { changes: [], cursor: 'c1', has_more: false, remaining: 0 })
  const rows = Object.entries(server.rows).flatMap(([model, held]) =>
    held.map((data) => ({ op: 'upsert', model, id: data.id, etag: '"1"', data }))
  )
  const around = (op: string) => ({ op, scope: null, model: null })
  return json(200, {
    changes: [around('snapshot_begin'), ...rows, around('snapshot_end')],
    cursor: 'c1',
    has_more: false,
  })
}

/** Refuses the next change alone: refused each time, one the phone wrongly sends again by itself would go forever. */
export function refuseOnce(answer: Record<string, unknown>): void {
  server.refuse = () => {
    server.refuse = () => undefined
    return answer
  }
}

export function startServer(): void {
  process.env.EXPO_PUBLIC_API_ORIGIN = 'http://api.testproject.test'
  stored.clear()
  stored.set('session_token', 'token-1')
  Object.assign(server, {
    reachable: true,
    sync: 200,
    me: { id: 'u1', language: 'en', offline_days: 30 },
    rows: { inbox: [{ ...ITEM }], profile: [{ ...PROFILE }] },
    refuse: () => undefined,
    asked: [],
  })
  global.fetch = answer as typeof fetch
}

/** The copy the app has open now, as its screens get it. */
export async function deviceCopy(): Promise<DeviceCopy | null> {
  const { result, unmount } = await renderHook(() => useDeviceCopy())
  const copy = result.current
  await unmount()
  return copy
}

/** Opens the person's copy and fills it. */
export async function openCopy(): Promise<DeviceCopy> {
  await act(() => keepCopy())
  const copy = (await deviceCopy()) as DeviceCopy
  await act(() => copy.sync())
  return copy
}

/** Ends what a test left open: a copy's engine asks again every minute. */
export async function stopServer(): Promise<void> {
  await act(() => forgetCopy())
}
