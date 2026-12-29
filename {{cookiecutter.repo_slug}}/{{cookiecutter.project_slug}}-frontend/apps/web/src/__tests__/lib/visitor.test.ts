import { BACKEND_TIMEOUT_MS, visitorFetch } from '@/lib/visitor'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const config = vi.hoisted(() => ({ FRONTEND_KEY: 'the-key', TLS: { TERMINATION: 'external' } }))
vi.mock('@/config/server', () => ({ serverConfig: () => config }))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test' } }))

const baseFetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('{}'))

function sent() {
  return new Headers(baseFetch.mock.lastCall?.[1]?.headers)
}

describe('visitorFetch', () => {
  beforeEach(() => {
    baseFetch.mockClear()
    config.FRONTEND_KEY = 'the-key'
  })

  it('names the visitor nginx said the page is for, with the key that proves it is the frontend asking', async () => {
    const fetch = visitorFetch(new Headers({ 'x-client-ip': '203.0.113.7' }), baseFetch)

    await fetch('http://api.test.test/v0/users/me/', { headers: { Cookie: 'sessionid=abc' } })

    expect(baseFetch.mock.lastCall?.[0]).toBe('http://api.test.test/v0/users/me/')
    expect(sent().get('X-Frontend-Key')).toBe('the-key')
    expect(sent().get('X-Visitor-Ip')).toBe('203.0.113.7')
    expect(sent().get('Cookie')).toBe('sessionid=abc')
  })

  it('names nobody without a key to prove it with', async () => {
    config.FRONTEND_KEY = ''

    await visitorFetch(new Headers({ 'x-client-ip': '203.0.113.7' }), baseFetch)('http://api.test.test/')

    expect([...sent().keys()]).toEqual(['x-forwarded-proto'])
  })

  it('names nobody when nginx named nobody', async () => {
    await visitorFetch(new Headers(), baseFetch)('http://api.test.test/', { headers: { Cookie: 'sessionid=abc' } })

    expect([...sent().keys()]).toEqual(['cookie', 'x-forwarded-proto'])
  })

  it.each([
    ['time_zone=Europe%2FBerlin', 'Europe%2FBerlin'],
    ['sessionid=abc; time_zone=UTC; theme=dark', 'UTC'],
    ['last_time_zone=UTC', null],
    ['time_zone=', null],
  ])('passes on the time zone this browser said it is in, of the cookies %s', async (cookie, said) => {
    await visitorFetch(new Headers({ cookie }), baseFetch)('http://auth.test.test/')

    expect(sent().get('X-Time-Zone')).toBe(said)
  })

  it('keeps the headers a Request brings, the session cookie among them', async () => {
    const request = new Request('http://auth.example.test/v0/browser/auth/session', {
      headers: { Cookie: 'sessionid=abc', Accept: 'application/json' },
    })

    await visitorFetch(new Headers({ 'x-client-ip': '203.0.113.7' }), baseFetch)(request, {
      headers: { Accept: 'text/plain' },
    })

    expect(sent().get('Cookie')).toBe('sessionid=abc')
    // init's own word wins over the Request's, as fetch has it.
    expect(sent().get('Accept')).toBe('text/plain')
    expect(sent().get('X-Visitor-Ip')).toBe('203.0.113.7')
  })

  it('keeps them when the Request comes alone, as the API clients send one', async () => {
    const request = new Request('http://auth.example.test/v0/browser/auth/session', {
      headers: { Cookie: 'sessionid=abc' },
    })

    await visitorFetch(new Headers({ host: 'example.test', 'x-forwarded-proto': 'https' }), baseFetch)(request)

    expect([sent().get('Cookie'), sent().get('X-Forwarded-Proto')]).toEqual(['sessionid=abc', 'https'])
  })

  it.each([
    ['https', 'https'],
    ['http', 'http'],
  ])('tells the backend the visitor came over %s, which a fetch to nginx over http would hide', async (proto, said) => {
    const page = new Headers({ host: 'example.test', 'x-forwarded-proto': proto })

    await visitorFetch(page, baseFetch)('http://api.example.test/')

    expect(sent().get('X-Forwarded-Proto')).toBe(said)
  })

  it("is the platform's own fetch unless given one", async () => {
    const platform = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'))

    await visitorFetch(new Headers({ 'x-client-ip': '203.0.113.7' }))('http://api.test.test/')

    expect(new Headers(platform.mock.lastCall?.[1]?.headers).get('X-Visitor-Ip')).toBe('203.0.113.7')
    platform.mockRestore()
  })

  it('looks the platform fetch up per call, so one installed after it was made is the one used', async () => {
    const fetch = visitorFetch(new Headers({ 'x-client-ip': '203.0.113.7' }))
    const later = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('{}'))
    vi.stubGlobal('fetch', later)

    await fetch('http://api.test.test/')

    expect(later).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })

  describe('on a backend that never answers', () => {
    let deadline: AbortController

    beforeEach(() => {
      deadline = new AbortController()
      vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    function sentSignal() {
      return baseFetch.mock.lastCall?.[1]?.signal
    }

    it.each([
      ['with', new Headers({ 'x-client-ip': '203.0.113.7' })],
      ['without', new Headers()],
    ])('gives up once the deadline passes, %s a visitor to name', async (_, requestHeaders) => {
      await visitorFetch(requestHeaders, baseFetch)('http://api.test.test/')

      expect(AbortSignal.timeout).toHaveBeenCalledWith(BACKEND_TIMEOUT_MS)
      expect(sentSignal()?.aborted).toBe(false)
      deadline.abort()
      expect(sentSignal()?.aborted).toBe(true)
    })

    it("leaves a caller's own signal to decide when it stops", async () => {
      const caller = new AbortController()

      await visitorFetch(new Headers(), baseFetch)('http://api.test.test/', { signal: caller.signal })

      expect(sentSignal()).toBe(caller.signal)
    })
  })
})
