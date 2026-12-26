import type { DeviceTables } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { vi } from 'vitest'

type Fields = Record<string, unknown> & { id: string }
type Pushed = { key: string; model: string; id: string; body: object; if_match?: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** The API as a device's copy talks to it: every row with its version, a change made from an older one refused. */
export function syncServer(owner: string, inbox: DeviceTables['inbox'][], profile: DeviceTables['profile']) {
  const rows = new Map<string, { version: number; fields: Fields }>()
  for (const item of inbox) rows.set(`inbox/${item.id}`, { version: 1, fields: { ...item } })
  rows.set(`profile/${owner}`, { version: 1, fields: { ...profile } })

  const server = {
    online: true,
    /** What every request but the page's gets, once it isn't 200. */
    answers: 200,
    refusal: null as { status: number; errors?: unknown } | null,
    /** The offline page, as its own request gets it. */
    page: () => new Response('<script src="/_next/static/chunks/a.js"></script>'),
    row: (model: string, id: string) => rows.get(`${model}/${id}`)!.fields,
    /** Somebody else's change to a row. */
    elsewhere(model: string, id: string, change: object) {
      const row = rows.get(`${model}/${id}`)!
      row.version += 1
      Object.assign(row.fields, change)
    },
    fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : null
      const { pathname, searchParams } = new URL(request ? request.url : String(input), 'http://app.example.test')
      if (!server.online) throw new TypeError('Failed to fetch')
      if (pathname === '/offline') return server.page()
      if (server.answers !== 200) return json({}, server.answers)
      if (pathname.includes('capabilities'))
        return json({ protocol: 1, push: { backend: 'views', max_entries: 50, max_bytes: null } })
      if (pathname.includes('push')) {
        const body = request ? await request.text() : String(init?.body)
        return json({ results: (JSON.parse(body) as { entries: Pushed[] }).entries.map(settle) })
      }
      const whole = { scope: null, model: null }
      const all = [...rows].map(([at, { version, fields }]) => ({
        op: 'upsert',
        model: at.split('/')[0],
        id: fields.id,
        etag: `"${version}"`,
        data: fields,
      }))
      const changes = [{ op: 'snapshot_begin', ...whole }, ...all, { op: 'snapshot_end', ...whole }]
      return json({ changes: searchParams.get('cursor') ? [] : changes, cursor: 'now', has_more: false })
    }),
  }
  function settle({ key, model, id, body, if_match }: Pushed) {
    const row = rows.get(`${model}/${id}`)!
    if (server.refusal) return { key, ...server.refusal }
    if (if_match !== `"${row.version}"`) return { key, status: 412, etag: `"${row.version}"`, current: row.fields }
    row.version += 1
    Object.assign(row.fields, body)
    return { key, status: 200, etag: `"${row.version}"`, data: row.fields }
  }
  return server
}
