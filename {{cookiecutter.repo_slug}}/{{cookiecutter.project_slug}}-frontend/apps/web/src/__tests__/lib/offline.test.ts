import { canKeepCopy, dropCopy, openCopy, registerWorker, sendLater, storeOfflinePage } from '@/lib/offline'
import { readKept, writeKept } from '@/lib/offlineKept'

import { offlineCopy } from '../support/offline'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const deleteDatabase = vi.hoisted(() => vi.fn(async (_name: string) => {}))
vi.mock('@isikk/core/sync', async (original) => {
  const sync = await original<typeof import('@isikk/core/sync')>()
  return { ...sync, createIndexedDBAdapter: () => ({ ...sync.createMemoryAdapter(), deleteDatabase }) }
})
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.example.test' }))

const KEPT = { user: 'u1', language: 'en', days: 30 }
const PAGE = `<link href="/_next/static/css/a.css"/><script src="/_next/static/chunks/b.js"></script>
<script>self.x("static/chunks/c.js","static/chunks/b.js",\\"static/media/f.woff2\\")</script>`

let subscription: object | null
let registration: { pushManager: { getSubscription: () => Promise<object | null> }; unregister: () => void } | undefined
const unregister = vi.fn()
const serviceWorker = {
  getRegistration: vi.fn(async (_scope: string) => registration),
  register: vi.fn(async (_script: string) => registration),
}
const stored = new Map<string, unknown>()
const cache = {
  addAll: vi.fn(async (files: string[]) => files.forEach((file) => stored.set(file, 'file'))),
  put: vi.fn(async (path: string, answer: unknown) => void stored.set(path, answer)),
  keys: async () => [...stored.keys()].map((path) => ({ url: `http://example.test${path}` })),
  delete: vi.fn(async (url: string) => stored.delete(new URL(url).pathname)),
}
const caches = { open: vi.fn(async (_name: string) => cache), delete: vi.fn(async (_name: string) => true) }

beforeEach(() => {
  vi.clearAllMocks()
  stored.clear()
  subscription = null
  registration = { pushManager: { getSubscription: async () => subscription }, unregister }
  vi.stubGlobal('caches', caches)
  vi.stubGlobal('indexedDB', {})
  Object.defineProperty(navigator, 'serviceWorker', { value: serviceWorker, configurable: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  window.localStorage.clear()
})

describe('canKeepCopy', () => {
  it('needs a database, stored pages and a worker', () => {
    expect(canKeepCopy()).toBe(true)
    Reflect.deleteProperty(navigator, 'serviceWorker')
    expect(canKeepCopy()).toBe(false)
  })

  it.each(['caches', 'indexedDB'])('is false in a browser with no %s', (missing) => {
    vi.unstubAllGlobals()
    vi.stubGlobal(missing === 'caches' ? 'indexedDB' : 'caches', {})
    expect(canKeepCopy()).toBe(false)
  })
})

describe('openCopy', () => {
  it("asks the API with this browser's session, and only pauses once that has ended", async () => {
    const fetch = vi.fn(
      async (_input: Request | URL | string, _init?: RequestInit) => new Response('{}', { status: 401 })
    )
    vi.stubGlobal('fetch', fetch)
    const copy = await openCopy('u1')
    await copy.sync()

    const [input, init] = fetch.mock.calls[0]
    const request = input instanceof Request ? input : new Request(input, init)
    expect(new URL(request.url).origin).toBe('http://api.example.test')
    expect(request.credentials).toBe('include')
    expect(copy.status().paused).toBe('unauthorized')
    copy.close()
  })
})

describe('storeOfflinePage', () => {
  const page = (init: ResponseInit = {}, html = PAGE) =>
    vi.fn(async (_path: string, _init: RequestInit) => new Response(html, init))

  it('stores the page as somebody signed out gets it, with every file it names, and forgets older ones', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-04T10:00:00Z'), toFake: ['Date'] })
    writeKept(KEPT)
    stored.set('/_next/static/chunks/old.js', 'file')
    const fetch = page()
    vi.stubGlobal('fetch', fetch)

    await storeOfflinePage('tr')

    expect(fetch).toHaveBeenCalledExactlyOnceWith('/offline', {
      credentials: 'omit',
      headers: { 'Accept-Language': 'tr' },
    })
    expect(caches.open).toHaveBeenCalledWith('offline-page')
    expect([...stored.keys()].sort()).toEqual([
      '/_next/static/chunks/b.js',
      '/_next/static/chunks/c.js',
      '/_next/static/css/a.css',
      '/_next/static/media/f.woff2',
      '/offline',
    ])
    expect(await (stored.get('/offline') as Response).text()).toBe(PAGE)
    expect(readKept()).toEqual({ ...KEPT, page: '2026-03-04' })

    await storeOfflinePage('tr')
    expect(fetch).toHaveBeenCalledOnce()
    vi.setSystemTime(new Date('2026-03-05T00:00:00Z'))
    await storeOfflinePage('tr')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('stores nothing for a browser that keeps no copy, or stopped meanwhile', async () => {
    const fetch = page()
    vi.stubGlobal('fetch', fetch)
    await storeOfflinePage('en')
    expect(fetch).not.toHaveBeenCalled()

    writeKept(KEPT)
    cache.addAll.mockImplementationOnce(async () => window.localStorage.clear())
    await storeOfflinePage('en')
    expect(window.localStorage.length).toBe(0)
  })

  it('keeps what a sync wrote down meanwhile', async () => {
    writeKept(KEPT)
    vi.stubGlobal('fetch', page())
    cache.addAll.mockImplementationOnce(async () => writeKept({ ...KEPT, synced: 7 }))
    await storeOfflinePage('en')
    expect(readKept()).toMatchObject({ synced: 7, page: expect.any(String) })
  })

  it('stores a page that names no files', async () => {
    writeKept(KEPT)
    vi.stubGlobal('fetch', page({}, '<p>hi</p>'))
    await storeOfflinePage('en')
    expect([...stored.keys()]).toEqual(['/offline'])
  })

  it.each([
    ['refused', () => new Response('', { status: 503 })],
    ['sent elsewhere', () => Object.defineProperty(new Response(PAGE), 'redirected', { value: true })],
  ])('stores no page that was %s', async (_how, answer) => {
    writeKept(KEPT)
    vi.stubGlobal('fetch', async () => answer())
    await storeOfflinePage('en')
    expect(stored.size).toBe(0)
    expect(readKept()).toEqual(KEPT)
  })
})

describe('registerWorker', () => {
  it('takes the one worker push uses too', async () => {
    expect(await registerWorker()).toBe(registration)
    expect(serviceWorker.register).toHaveBeenCalledWith('/push-sw.js')
  })
})

describe('dropCopy', () => {
  it('deletes the database, the page and the worker, and forgets whose it was', async () => {
    writeKept(KEPT)
    await dropCopy('u1')

    expect(readKept()).toBeNull()
    expect(deleteDatabase).toHaveBeenCalledExactlyOnceWith('sync-u1')
    expect(caches.delete).toHaveBeenCalledExactlyOnceWith('offline-page')
    expect(serviceWorker.getRegistration).toHaveBeenCalledWith('/')
    expect(unregister).toHaveBeenCalledOnce()
  })

  it('leaves the worker to push while this browser takes pushes, and needs none there', async () => {
    subscription = {}
    await dropCopy('u1')
    registration = undefined
    await dropCopy('u1')
    expect(unregister).not.toHaveBeenCalled()
  })
})

describe('sendLater', () => {
  it('leaves the change in the copy, and says whether there was one to leave it in', async () => {
    const { copy } = await offlineCopy()
    const write = (held: typeof copy) => held.update('profile', 'u1', { first_name: 'Ada' })

    expect(await sendLater(null, write)).toBe(false)
    expect(await sendLater(copy, write)).toBe(true)
    expect((await copy.get('profile', 'u1'))?.first_name).toBe('Ada')
    expect(await sendLater(copy, (held) => held.update('profile', 'gone', {}))).toBe(false)
    copy.close()
  })
})
