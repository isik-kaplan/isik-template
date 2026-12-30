import { redirect } from 'next/navigation'

import { createApi, createAuthApi } from '@/lib/apiClients'
import { useResumableAct } from '@/lib/pendingAct'
import { broadcastSessionCleared } from '@/lib/sessionChannel'

import { renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/sessionChannel', () => ({ LOGIN_PATH: '/auth/login', broadcastSessionCleared: vi.fn() }))

function responseWith(headers: Record<string, string>) {
  return new Response(null, { headers })
}

describe('createApi auto-logout wrapping', () => {
  const originalLocation = window.location

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it('passes an ordinary response through untouched, using the given baseFetch', async () => {
    const baseFetch = vi.fn(async () => responseWith({}))
    const api = createApi('http://api.test', { baseFetch })

    await api.me()

    expect(baseFetch).toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
    expect(broadcastSessionCleared).not.toHaveBeenCalled()
  })

  it('says which permission a refused act wanted', async () => {
    const missing = { all_of: [{ name: 'a:b:c', title: 'Do that' }] }
    const baseFetch = vi.fn(async () => Response.json({ missing }, { status: 403 }))

    await createApi('http://api.test', { baseFetch }).tryMyEmailAgain('k' as never)

    expect(toast.error).toHaveBeenCalledWith("This takes a permission you don't have: Do that.")
  })

  it('broadcasts and hard-navigates in the browser when the session was cleared', async () => {
    Object.defineProperty(window, 'location', { value: { href: '' }, writable: true })
    const baseFetch = vi.fn(async () => responseWith({ 'X-Session-Cleared': '1' }))
    const api = createApi('http://api.test', { baseFetch })

    await api.me()

    expect(broadcastSessionCleared).toHaveBeenCalledOnce()
    expect(window.location.href).toBe('/auth/login')
    expect(redirect).not.toHaveBeenCalled()
  })

  it('redirects server-side when the session was cleared and there is no window', async () => {
    vi.stubGlobal('window', undefined)
    const baseFetch = vi.fn(async () => responseWith({ 'X-Session-Cleared': '1' }))
    const api = createApi('http://api.test', { baseFetch })

    await api.me()

    expect(redirect).toHaveBeenCalledWith('/auth/login')
    expect(broadcastSessionCleared).not.toHaveBeenCalled()
  })

  it.each([
    ['/profile', '/auth/age'],
    ['/auth/age', ''],
  ])('sends somebody who owes a birth date from %s to the question', async (pathname, expected) => {
    Object.defineProperty(window, 'location', { value: { href: '', pathname }, writable: true })
    const api = createApi('http://api.test', {
      baseFetch: vi.fn(async () => new Response('{}', { status: 403, headers: { 'X-Age-Required': '1' } })),
    })
    const answered = vi.fn()

    void api.me().then(answered)
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(window.location.href).toBe(expected)
    // Away from the question the page leaves, so its caller shows no error first.
    expect(answered).toHaveBeenCalledTimes(expected ? 0 : 1)
    // Next's own redirect is the server's: here it would throw into whoever called.
    expect(redirect).not.toHaveBeenCalled()
  })

  it('sends them there from the server too', async () => {
    vi.stubGlobal('window', undefined)
    vi.mocked(redirect).mockImplementationOnce(() => {
      throw new Error('NEXT_REDIRECT')
    })
    const api = createApi('http://api.test', { baseFetch: vi.fn(async () => responseWith({ 'X-Age-Required': '1' })) })

    await expect(api.me()).rejects.toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenCalledWith('/auth/age')
  })

  it('names a network failure by the call that failed', async () => {
    const baseFetch = vi.fn(async () => Promise.reject(new TypeError('fetch failed')))
    const api = createApi('http://api.test', { baseFetch })

    await expect(api.me()).rejects.toThrow(/^fetch failed: GET http:\/\/api\.test\/v0\/users\/me\/$/)
  })

  it("leaves Next's redirect throw alone rather than renaming it a fetch failure", async () => {
    vi.stubGlobal('window', undefined)
    const thrown = new Error('NEXT_REDIRECT')
    vi.mocked(redirect).mockImplementationOnce(() => {
      throw thrown
    })
    const api = createApi('http://api.test', {
      baseFetch: vi.fn(async () => responseWith({ 'X-Session-Cleared': '1' })),
    })

    await expect(api.me()).rejects.toBe(thrown)
  })
})

describe('the fetch a client uses without being given one', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('for the API is the global fetch at the time of the call, not when the client was made', async () => {
    const api = createApi('http://api.test')
    const later = vi.fn(async () => responseWith({}))
    vi.stubGlobal('fetch', later)

    await api.me()

    expect(later).toHaveBeenCalledOnce()
  })

  it('for the auth API is the global fetch at the time of the call, not when the client was made', async () => {
    const auth = createAuthApi('http://auth.test')
    const later = vi.fn(async () => responseWith({}))
    vi.stubGlobal('fetch', later)

    await auth.session()

    expect(later).toHaveBeenCalledOnce()
  })
})

describe('createAuthApi auto-logout wrapping', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('passes an ordinary response through untouched, using the given baseFetch', async () => {
    const baseFetch = vi.fn(async () => responseWith({}))
    const auth = createAuthApi('http://auth.test', { baseFetch, cookieHeader: 'csrftoken=abc' })

    await auth.session()

    expect(baseFetch).toHaveBeenCalled()
    expect(broadcastSessionCleared).not.toHaveBeenCalled()
  })

  it('broadcasts and hard-navigates when the session was cleared', async () => {
    const originalLocation = window.location
    Object.defineProperty(window, 'location', { value: { href: '' }, writable: true })
    const baseFetch = vi.fn(async () => responseWith({ 'X-Session-Cleared': '1' }))
    const auth = createAuthApi('http://auth.test', { baseFetch, cookieHeader: 'csrftoken=abc' })

    await auth.session()

    expect(broadcastSessionCleared).toHaveBeenCalledOnce()
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })
})

describe('the re-authentication gate', () => {
  const originalLocation = window.location

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it.each([
    ['createApi', () => createApi('http://api.test', { baseFetch: refusedFetch() }).me()],
    [
      'createAuthApi',
      () => createAuthApi('http://auth.test', { baseFetch: refusedFetch(), cookieHeader: 'a=b' }).emails(),
    ],
  ])('%s sends the browser to prove it is them and back to this page, and never settles', async (_, call) => {
    Object.defineProperty(window, 'location', {
      value: { href: '', pathname: '/profile/emails', search: '?tab=1' },
      writable: true,
    })

    const settled = await Promise.race([
      call().then(() => true),
      new Promise((resolve) => setTimeout(resolve, 20, false)),
    ])

    expect(settled).toBe(false)
    expect(window.location.href).toBe('/auth/prove?next=%2Fprofile%2Femails%3Ftab%3D1')
    expect(broadcastSessionCleared).not.toHaveBeenCalled()
  })

  it('passes the refusal through untouched where there is no browser to send anywhere', async () => {
    vi.stubGlobal('window', undefined)
    const api = createApi('http://api.test', { baseFetch: refusedFetch() })

    const { response } = await api.me()

    expect(response.headers.get('X-Reauthentication-Required')).toBe('1')
    expect(redirect).not.toHaveBeenCalled()
  })
})

describe('a request the backend may ask a proof for', () => {
  const ok = () => vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
  const WRITE = { 'If-Match': '"1"', 'Idempotency-Key': 'k' } as never

  it('is refused unsent outside a resumable act, naming what to do instead', async () => {
    const baseFetch = ok()

    await expect(
      createApi('http://api.test', { baseFetch }).updateUser('u1', { is_active: false }, WRITE)
    ).rejects.toThrow(
      "PATCH /v0/users/{id}/ may need a fresh proof of who's acting: send it from useResumableAct, so it runs again once proved."
    )
    expect(baseFetch).not.toHaveBeenCalled()
  })

  it("is refused so by the auth API's client too", async () => {
    const baseFetch = ok()

    await expect(
      createAuthApi('http://auth.test', { baseFetch, cookieHeader: 'a=b' }).addEmail('a@b.cd')
    ).rejects.toThrow('POST /v0/browser/account/email may need a fresh proof')
    expect(baseFetch).not.toHaveBeenCalled()
  })

  it('is sent from inside one, as is anything ungated from anywhere', async () => {
    const baseFetch = ok()
    const { result } = renderHook(() =>
      useResumableAct('people:save', () =>
        createApi('http://api.test', { baseFetch }).updateUser('u1', { is_active: false }, WRITE)
      )
    )

    await result.current(undefined)
    await createApi('http://api.test', { baseFetch }).me()
    expect(baseFetch).toHaveBeenCalledTimes(2)
  })
})

describe('the second-factor gate', () => {
  const originalLocation = window.location
  const gatedFetch = () =>
    vi.fn(async () => new Response(null, { status: 403, headers: { 'X-Second-Factor-Required': '1' } }))

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it.each([
    ['createApi', () => createApi('http://api.test', { baseFetch: gatedFetch() }).me()],
    [
      'createAuthApi',
      () => createAuthApi('http://auth.test', { baseFetch: gatedFetch(), cookieHeader: 'a=b' }).emails(),
    ],
  ])('%s sends the browser to set one up, and never settles', async (_, call) => {
    Object.defineProperty(window, 'location', { value: { href: '', pathname: '/webhooks' }, writable: true })

    const settled = await Promise.race([
      call().then(() => true),
      new Promise((resolve) => setTimeout(resolve, 20, false)),
    ])

    expect(settled).toBe(false)
    expect(window.location.href).toBe('/profile/two-factor')
    expect(redirect).not.toHaveBeenCalled()
  })

  it('leaves the refusal to the caller on the setup page itself, so it never sends the page to itself', async () => {
    Object.defineProperty(window, 'location', { value: { href: '', pathname: '/profile/two-factor' }, writable: true })

    const { response } = await createApi('http://api.test', { baseFetch: gatedFetch() }).me()

    expect(response.status).toBe(403)
    expect(window.location.href).toBe('')
  })

  it('redirects to the setup page on the server', async () => {
    vi.stubGlobal('window', undefined)
    const thrown = new Error('NEXT_REDIRECT')
    vi.mocked(redirect).mockImplementationOnce(() => {
      throw thrown
    })

    await expect(createApi('http://api.test', { baseFetch: gatedFetch() }).me()).rejects.toBe(thrown)
    expect(redirect).toHaveBeenCalledWith('/profile/two-factor')
  })
})

function refusedFetch() {
  return vi.fn(async () => responseWith({ 'X-Reauthentication-Required': '1' }))
}
