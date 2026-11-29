import { BACKEND_TIMEOUT_MS, visitorFetch } from '@/lib/visitor'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const config = vi.hoisted(() => ({ FRONTEND_KEY: 'the-key' }))
vi.mock('@/config/server', () => ({ serverConfig: () => config }))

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

    expect([...sent().keys()]).toEqual([])
  })

  it('names nobody when nginx named nobody', async () => {
    await visitorFetch(new Headers(), baseFetch)('http://api.test.test/', { headers: { Cookie: 'sessionid=abc' } })

    expect([...sent().keys()]).toEqual(['cookie'])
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
