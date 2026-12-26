import { type DeviceCopyOptions, isPastKeeping, openDeviceCopy } from '../offline'
import { createMemoryAdapter } from '@isikk/core/sync'
import { describe, expect, it, vi } from 'vitest'

const BASE = 'http://api.example.test'
const ITEM = { id: '0190a3b0-0000-7000-8000-000000000001', user: 'u1', kind: 'welcome', read_at: null, created_at: '' }

describe('openDeviceCopy', () => {
  it("fills a person's tables from the API and sends what was changed, under its sync address", async () => {
    const asked: string[] = []
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(input instanceof Request ? input.url : String(input))
      asked.push(pathname)
      if (pathname.endsWith('/capabilities/') || pathname.endsWith('/capabilities'))
        return json({ protocol: 1, push: { backend: 'views', max_entries: 50, max_bytes: null } })
      return json({
        changes: [
          { op: 'snapshot_begin', scope: null, model: null },
          { op: 'upsert', model: 'inbox', id: ITEM.id, etag: '"1"', data: ITEM },
          { op: 'snapshot_end', scope: null, model: null },
        ],
        cursor: 'c1',
        has_more: false,
      })
    })
    const copy = await openDeviceCopy({
      adapter: createMemoryAdapter(),
      user: 'u1',
      baseUrl: BASE,
      fetch: fetch as DeviceCopyOptions['fetch'],
    })

    expect([...copy.resources.keys()].sort()).toEqual(['inbox', 'profile'])
    await copy.sync()

    expect(asked.every((path) => path.startsWith('/v0/sync/'))).toBe(true)
    expect(await copy.query('inbox', { index: ['created_at'] })).toEqual([ITEM])
    expect(await copy.count('profile')).toBe(0)
    copy.close()
  })
})

describe('a notification read here and somewhere else', () => {
  async function conflicting(current: object) {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname, searchParams } = new URL(input instanceof Request ? input.url : String(input))
      if (/capabilities\/?$/.test(pathname))
        return json({ protocol: 1, push: { backend: 'views', max_entries: 50, max_bytes: null } })
      if (searchParams.get('cursor')) return json({ changes: [], cursor: 'c1', has_more: false })
      if (/push\/?$/.test(pathname)) {
        const { entries } = JSON.parse(String(init?.body)) as { entries: { key: string }[] }
        return json({ results: entries.map(({ key }) => ({ key, status: 412, etag: '"2"', current })) })
      }
      return json({
        changes: [
          { op: 'snapshot_begin', scope: null, model: null },
          { op: 'upsert', model: 'inbox', id: ITEM.id, etag: '"1"', data: ITEM },
          { op: 'upsert', model: 'profile', id: 'u1', etag: '"1"', data: { id: 'u1', first_name: 'Jane' } },
          { op: 'snapshot_end', scope: null, model: null },
        ],
        cursor: 'c1',
        has_more: false,
      })
    }
    const copy = await openDeviceCopy({
      adapter: createMemoryAdapter(),
      user: 'u1',
      baseUrl: BASE,
      fetch: fetch as DeviceCopyOptions['fetch'],
    })
    await copy.sync()
    return copy
  }

  it('is read, and there is nothing to ask', async () => {
    const copy = await conflicting({ ...ITEM, read_at: 'theirs' })
    await copy.update('inbox', ITEM.id, { read_at: 'mine' })
    await copy.sync()

    await vi.waitFor(async () => expect(await copy.pendingEntries()).toEqual([]))
    expect((await copy.get('inbox', ITEM.id))?.read_at).toBe('theirs')
    copy.close()
  })

  it('leaves a name changed twice to its person', async () => {
    const copy = await conflicting({ id: 'u1', first_name: 'Grace', read_at: 'theirs' })
    await copy.update('profile', 'u1', { first_name: 'Ada' })
    await copy.sync()
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect((await copy.pendingEntries({ state: 'conflict' })).map(({ model }) => model)).toEqual(['profile'])
    copy.close()
  })
})

describe('isPastKeeping', () => {
  const day = 24 * 60 * 60 * 1000
  it.each([
    [null, false],
    [0, false],
    [-1, true],
  ])('a copy brought up to date %s ms from its last day is past it: %s', (left, past) => {
    const now = 100 * day
    expect(isPastKeeping(left === null ? null : now - 30 * day + left, 30, now)).toBe(past)
  })

  it('counts to now', () => {
    expect(isPastKeeping(Date.now(), 1)).toBe(false)
    expect(isPastKeeping(Date.now() - 2 * day, 1)).toBe(true)
  })
})
