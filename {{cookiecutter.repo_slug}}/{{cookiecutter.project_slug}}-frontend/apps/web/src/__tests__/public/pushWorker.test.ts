import { readFileSync } from 'fs'
import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ORIGIN = 'https://example.test'
type FetchEvent = { request: object; respondWith: (answer: Promise<Response>) => void }

const stored = new Map<string, Response>()
const fetch = vi.fn(async (_request: object) => new Response('live'))
let asked: (event: FetchEvent) => void

beforeEach(() => {
  stored.clear()
  fetch.mockReset().mockImplementation(async () => new Response('live'))
  const listeners: Record<string, (event: never) => void> = {}
  const self = {
    location: { origin: ORIGIN },
    caches: {
      match: async (key: string | { url: string }) =>
        stored.get(typeof key === 'string' ? key : new URL(key.url).pathname),
    },
    addEventListener: (name: string, listener: (event: never) => void) => (listeners[name] = listener),
  }
  const redirecting = { redirect: (url: string) => new Response(null, { status: 302, headers: { Location: url } }) }
  new Function('self', 'fetch', 'Response', readFileSync(path.resolve('public/push-sw.js'), 'utf8'))(
    self,
    fetch,
    redirecting
  )
  asked = listeners.fetch as typeof asked
})

/** What the worker answers a request with; undefined where it leaves it to the browser. */
function answer(address: string, { mode = 'no-cors', method = 'GET' } = {}): Promise<Response> | undefined {
  let answered: Promise<Response> | undefined
  asked({
    request: { url: new URL(address, ORIGIN).href, mode, method },
    respondWith: (given) => (answered = given),
  })
  return answered
}
const navigate = (address: string) => answer(address, { mode: 'navigate' }) as Promise<Response>
const cut = () => fetch.mockRejectedValue(new TypeError('Failed to fetch'))

describe('the worker, for pages', () => {
  it('stays out of the way while there is internet', async () => {
    stored.set('/offline', new Response('stored'))
    expect(await (await navigate('/profile')).text()).toBe('live')
  })

  it('opens the offline page instead of one it cannot reach, saying which that was', async () => {
    stored.set('/offline', new Response('stored'))
    cut()
    expect((await navigate('/profile/details?tab=1&b=2')).headers.get('Location')).toBe(
      '/offline?from=%2Fprofile%2Fdetails%3Ftab%3D1%26b%3D2'
    )
    expect(await (await navigate('/offline?from=%2F')).text()).toBe('stored')
  })

  it('leaves the failure as it was with no page stored', async () => {
    cut()
    await expect(navigate('/profile')).rejects.toThrow('Failed to fetch')
  })
})

describe('the worker, for files', () => {
  it('answers a file of the page from what is stored once it cannot be reached', async () => {
    const file = '/_next/static/chunks/a.js'
    stored.set(file, new Response('stored'))
    expect(await (await answer(file))?.text()).toBe('live')
    cut()
    expect(await (await answer(file))?.text()).toBe('stored')
    await expect(answer('/_next/static/chunks/b.js')).rejects.toThrow('Failed to fetch')
  })

  it.each([
    ['/icon/32', {}],
    ['/profile', { method: 'POST', mode: 'navigate' }],
    ['https://other.test/_next/static/chunks/a.js', {}],
  ])('has nothing to do with %s %j', (address, request) => {
    expect(answer(address, request)).toBeUndefined()
  })
})
