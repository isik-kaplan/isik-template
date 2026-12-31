import { AppAuthApi } from '../app'
import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('AppAuthApi', () => {
  it('defaults to the global fetch when no baseFetch is supplied', async () => {
    const globalFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    vi.stubGlobal('fetch', globalFetch)
    try {
      const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn() })
      await api.session()
      expect(globalFetch).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('looks the global fetch up per call, so one installed after it was made is the one used', async () => {
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn() })
    const later = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    vi.stubGlobal('fetch', later)
    try {
      await api.session()
      expect(later).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test.prop([fc.stringMatching(/^[A-Za-z0-9]+$/)])(
    'sends whatever token getToken returns as X-Session-Token, verbatim',
    async (token) => {
      const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
      const api = new AppAuthApi('https://api.example.test', { getToken: () => token, setToken: vi.fn(), baseFetch })
      await api.session()
      const [, init] = baseFetch.mock.calls[0]
      expect(new Headers(init?.headers).get('X-Session-Token')).toBe(token)
    }
  )

  it('sends no X-Session-Token header when there is no stored token yet', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn(), baseFetch })
    await api.session()
    const [, init] = baseFetch.mock.calls[0]
    expect(new Headers(init?.headers).has('X-Session-Token')).toBe(false)
  })

  it('supports an async getToken', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    const api = new AppAuthApi('https://api.example.test', {
      getToken: async () => 'async-token',
      setToken: vi.fn(),
      baseFetch,
    })
    await api.session()
    const [, init] = baseFetch.mock.calls[0]
    expect(new Headers(init?.headers).get('X-Session-Token')).toBe('async-token')
  })

  it('captures a fresh session_token from a response and hands it to setToken', async () => {
    const setToken = vi.fn()
    const baseFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ status: 200, data: { user: {} }, meta: { is_authenticated: true, session_token: 'new-token' } })
    )
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken, baseFetch })
    await api.login({ email: 'j@test.test', password: 'x' })
    expect(setToken).toHaveBeenCalledWith('new-token')
  })

  it('does not call setToken when a response carries no session_token', async () => {
    const setToken = vi.fn()
    const baseFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ status: 200, data: { user: {} }, meta: { is_authenticated: true } })
    )
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken, baseFetch })
    await api.session()
    expect(setToken).not.toHaveBeenCalled()
  })

  it('tolerates a non-JSON response body without throwing', async () => {
    const setToken = vi.fn()
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('not json', { status: 500 }))
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken, baseFetch })
    await expect(api.session()).resolves.toBeDefined()
    expect(setToken).not.toHaveBeenCalled()
  })

  it('clears the token on logout even when the response carries none of its own', async () => {
    const setToken = vi.fn()
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    const api = new AppAuthApi('https://api.example.test', { getToken: () => 'old-token', setToken, baseFetch })
    await api.logout()
    expect(setToken).toHaveBeenCalledWith(null)
  })

  it('signs up by POSTing to the app signup endpoint', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ status: 200, data: { user: {} }, meta: { is_authenticated: true } })
    )
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn(), baseFetch })
    await api.signup({ username: 'jane', email: 'j@test.test', password: 'x' })
    const [input] = baseFetch.mock.calls[0]
    const url = input instanceof Request ? input.url : String(input)
    expect(url).toContain('/v0/app/auth/signup')
  })

  it.each([
    ['a 200 with is_authenticated true', { data: { user: {} }, meta: { is_authenticated: true } }, true],
    ['a 200 with is_authenticated false', { data: { user: {} }, meta: { is_authenticated: false } }, false],
  ])('isAuthenticated() reads meta.is_authenticated from %s', async (_label, body, expected) => {
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, ...body }))
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn(), baseFetch })
    expect(await api.isAuthenticated()).toBe(expected)
  })

  it("isAuthenticated() falls back to a 401 error body's own meta", async () => {
    const baseFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ status: 401, data: { flows: [] }, meta: { is_authenticated: false } }, 401)
    )
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn(), baseFetch })
    expect(await api.isAuthenticated()).toBe(false)
  })

  it('isAuthenticated() defaults to false when neither data nor error carries meta', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response(null, { status: 500 }))
    const api = new AppAuthApi('https://api.example.test', { getToken: () => null, setToken: vi.fn(), baseFetch })
    expect(await api.isAuthenticated()).toBe(false)
  })

  it('answers the pending second-factor challenge on the app tree', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    const api = new AppAuthApi('https://auth.example.test', { getToken: () => 't', setToken: vi.fn(), baseFetch })
    await api.completeMfaChallenge('123456')
    const [request] = baseFetch.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe('POST')
    expect(request.url).toBe('https://auth.example.test/v0/app/auth/2fa/authenticate')
    expect(await request.json()).toEqual({ code: '123456' })
  })

  it.each([
    [
      'requestReauthenticationCode',
      [{ phone: '+14155550100' }],
      '/v0/app/auth/reauthenticate/code/request',
      { phone: '+14155550100' },
    ],
    ['confirmReauthenticationCode', ['AB12CD'], '/v0/app/auth/reauthenticate/code/confirm', { code: 'AB12CD' }],
  ] as const)('%s() posts to the app tree', async (method, args, path, body) => {
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    const api = new AppAuthApi('https://auth.example.test', { getToken: () => 't', setToken: vi.fn(), baseFetch })
    await (api[method] as (...a: unknown[]) => Promise<unknown>)(...args)
    const [request] = baseFetch.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe('POST')
    expect(request.url).toBe(`https://auth.example.test${path}`)
    expect(await request.json()).toEqual(body)
  })

  it.each([
    ['totpStatus', [], 'GET', '/v0/app/account/authenticators/totp', undefined],
    ['activateTotp', ['654321'], 'POST', '/v0/app/account/authenticators/totp', { code: '654321' }],
    ['recoveryCodes', [], 'GET', '/v0/app/account/authenticators/recovery-codes', undefined],
    ['authenticators', [], 'GET', '/v0/app/account/authenticators', undefined],
    ['deactivateTotp', [], 'DELETE', '/v0/app/account/authenticators/totp', undefined],
    ['regenerateRecoveryCodes', [], 'POST', '/v0/app/account/authenticators/recovery-codes', undefined],
    ['reauthenticateWithCode', ['123456'], 'POST', '/v0/app/auth/2fa/reauthenticate', { code: '123456' }],
    ['webauthnCreationOptions', [], 'GET', '/v0/app/account/authenticators/webauthn', undefined],
    ['webauthnCreationOptions', [true], 'GET', '/v0/app/account/authenticators/webauthn?passwordless=', undefined],
    [
      'addWebauthn',
      [{ id: 'c' }, 'Phone'],
      'POST',
      '/v0/app/account/authenticators/webauthn',
      { credential: { id: 'c' }, name: 'Phone' },
    ],
{% if cookiecutter.invitations != "excluded" %}    ['awaitedEmailCode', [], 'GET', '/v0/app/auth/email/verify', undefined],
    ['resendEmailCode', [], 'POST', '/v0/app/auth/email/verify/resend', undefined],
{% endif %}    ['removeWebauthn', [[3, 4]], 'DELETE', '/v0/app/account/authenticators/webauthn', { authenticators: [3, 4] }],
    ['passkeyLoginOptions', [], 'GET', '/v0/app/auth/webauthn/login', undefined],
    ['loginWithPasskey', [{ id: 'c' }], 'POST', '/v0/app/auth/webauthn/login', { credential: { id: 'c' } }],
    ['webauthnChallengeOptions', [], 'GET', '/v0/app/auth/webauthn/authenticate', undefined],
    [
      'completeWebauthnChallenge',
      [{ id: 'c' }],
      'POST',
      '/v0/app/auth/webauthn/authenticate',
      { credential: { id: 'c' } },
    ],
    ['webauthnReauthenticationOptions', [], 'GET', '/v0/app/auth/webauthn/reauthenticate', undefined],
    [
      'reauthenticateWithWebauthn',
      [{ id: 'c' }],
      'POST',
      '/v0/app/auth/webauthn/reauthenticate',
      { credential: { id: 'c' } },
    ],
{%- if cookiecutter.social_login != "excluded" %}
    [
      'loginWithProviderToken',
      ['google', { id_token: 'x' }],
      'POST',
      '/v0/app/auth/provider/token',
      { provider: 'google', process: 'login', token: { id_token: 'x' } },
    ],
    [
      'connectWithProviderToken',
      ['apple', { id_token: 'y' }],
      'POST',
      '/v0/app/auth/provider/token',
      { provider: 'apple', process: 'connect', token: { id_token: 'y' } },
    ],
    [
      'appleTokenFromBrowser',
      [{ secret: 's', code: 'c' }],
      'POST',
      '/v0/app/auth/provider/apple/token',
      { secret: 's', code: 'c' },
    ],
    ['providerReauthenticationNonce', [], 'POST', '/v0/app/auth/provider/reauthenticate/nonce', undefined],
    [
      'reauthenticateWithProviderToken',
      ['apple', { id_token: 'z' }],
      'POST',
      '/v0/app/auth/provider/reauthenticate/token',
      { provider: 'apple', process: 'login', token: { id_token: 'z' } },
    ],
{%- endif %}
  ] as const)('%s() reaches the app tree', async (method, args, verb, path, body) => {
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse({ status: 200, data: {}, meta: {} }))
    const api = new AppAuthApi('https://auth.example.test', { getToken: () => 't', setToken: vi.fn(), baseFetch })
    await (api[method] as (...a: unknown[]) => Promise<unknown>)(...args)
    const [request] = baseFetch.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe(verb)
    expect(request.url).toBe(`https://auth.example.test${path}`)
    if (body) expect(await request.json()).toEqual(body)
  })

  it("reads allauth's configuration from the app tree", async () => {
    const config = { status: 200, data: { account: { is_open_for_signup: false } } }
    const baseFetch = vi.fn<typeof fetch>(async () => jsonResponse(config))
    const api = new AppAuthApi('https://auth.example.test', { getToken: () => 't', setToken: vi.fn(), baseFetch })
    const { data } = await api.config()
    const [request] = baseFetch.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe('GET')
    expect(request.url).toBe('https://auth.example.test/v0/app/config')
    expect(data).toEqual(config)
  })
})
