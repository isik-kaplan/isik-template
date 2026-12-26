import { forgetCopy, keepCopy, useDeviceCopy } from '@/lib/offline'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { kept, locked } from '../store'
import { type Call, json, serve } from './server'
import { act, renderHook } from '@testing-library/react-native'

export type Fields = Record<string, unknown> & { id: string }
type Stored = { version: number; fields: Fields }
type Pushed = { key: string; method: string; model: string; id: string; body: Partial<Fields>; if_match?: string }

/** A sync backend that keeps every row's version, and refuses a change made from an older one as the real one does. */
export function syncBackend(tables: Record<string, Fields[]>) {
  const rows = new Map<string, Stored>()
  for (const [model, all] of Object.entries(tables))
    for (const fields of all) rows.set(`${model}/${fields.id}`, { version: 1, fields: { ...fields } })
  const tag = ({ version }: Stored) => `"${version}"`

  const backend = {
    /** No request gets an answer. */
    down: false,
    /** The sync routes answer that they are busy. */
    busy: false,
    /** Whoever asks for users/me; undefined refuses them. */
    me: undefined as Record<string, unknown> | undefined,
    /** What any change is refused with. */
    refusal: undefined as { status: number; errors: unknown } | undefined,
    row: (model: string, id: string) => rows.get(`${model}/${id}`)?.fields,
    /** Somebody else's change. */
    elsewhere(model: string, id: string, change: object) {
      const row = rows.get(`${model}/${id}`) as Stored
      row.version += 1
      Object.assign(row.fields, change)
    },
    answer(call: Call): Response {
      if (backend.down) throw new TypeError('Network request failed')
      if (call.path === '/v0/users/me/') return backend.me ? json(200, backend.me, { ETag: '"me"' }) : json(403, {})
      if (!call.path.startsWith('/v0/sync/')) return json(404, {})
      if (backend.busy) return json(503, {})
      if (call.path === '/v0/sync/capabilities')
        return json(200, { protocol: 1, push: { max_entries: 100, max_bytes: null } })
      if (call.path === '/v0/sync/push')
        return json(200, { results: (call.body as { entries: Pushed[] }).entries.map(settle) })
      if (call.search.includes('cursor=')) return json(200, { changes: [], cursor: 'now', has_more: false })
      const changes = [...rows].map(([at, row]) => ({
        op: 'upsert',
        model: at.split('/')[0],
        id: row.fields.id,
        etag: tag(row),
        data: row.fields,
      }))
      const whole = { scope: null, model: null }
      return json(200, {
        changes: [{ op: 'snapshot_begin', ...whole }, ...changes, { op: 'snapshot_end', ...whole }],
        cursor: 'now',
        has_more: false,
      })
    },
  }
  function settle({ key, model, id, body, if_match }: Pushed) {
    const row = rows.get(`${model}/${id}`) as Stored
    if (backend.refusal) return { key, ...backend.refusal }
    if (if_match !== tag(row)) return { key, status: 412, etag: tag(row), current: row.fields }
    row.version += 1
    Object.assign(row.fields, body)
    return { key, status: 200, etag: tag(row), data: row.fields }
  }
  return Object.assign(backend, { calls: serve((call) => backend.answer(call)) })
}

export const quiet = () => act(() => new Promise((settle) => setTimeout(settle, 5)))

/** The copy the app holds open, as a screen would get it. */
export async function openNow(): Promise<DeviceCopy | null> {
  const hook = await renderHook(() => useDeviceCopy())
  const copy = hook.result.current
  await hook.unmount()
  return copy
}

/** Signs this person in on a phone that held nothing, and fills their copy. */
export async function signedInWithCopy(backend: ReturnType<typeof syncBackend>, id: string): Promise<DeviceCopy> {
  await cleared()
  kept.set('session_token', `of-${id}`)
  backend.me = { id, language: 'en', offline_days: 30 }
  await act(() => keepCopy())
  const copy = (await openNow()) as DeviceCopy
  await act(() => copy.sync())
  return copy
}

/** A phone that holds no copy, so no engine goes on asking behind the next example. */
export async function cleared(): Promise<void> {
  locked.current = false
  await act(() => forgetCopy())
  kept.clear()
}
