import { AuthApi } from '../client'
import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'

describe('AuthApi', () => {
  test.prop([fc.stringMatching(/^[A-Za-z0-9]+$/)])(
    'forwards a server-side cookie header verbatim, never priming a csrftoken cookie',
    async (token) => {
      const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
      const api = new AuthApi('https://auth.example.test', {
        baseFetch,
        cookieHeader: `csrftoken=${token}`,
      })
      await api.session()
      expect(baseFetch).toHaveBeenCalledTimes(1)
      const [, init] = baseFetch.mock.calls[0]
      const headers = new Headers(init?.headers)
      expect(headers.get('X-CSRFToken')).toBe(token)
      expect(headers.get('Cookie')).toBe(`csrftoken=${token}`)
    }
  )

  it('primes the csrftoken cookie with one GET before an unsafe request when the browser has none yet', async () => {
    document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
    const baseFetch = vi.fn(async (input: RequestInfo | URL) => {
      if (input === 'https://auth.example.test/v0/browser/auth/session') document.cookie = 'csrftoken=primed-token'
      return new Response('{}', { status: 200 })
    })
    const api = new AuthApi('https://auth.example.test', { baseFetch })
    await api.login({ email: 'a@example.test', password: 'pw' })
    expect(baseFetch).toHaveBeenCalledTimes(2)
    const [, init] = baseFetch.mock.calls[1] as unknown as [Request, RequestInit]
    expect(new Headers(init.headers).get('X-CSRFToken')).toBe('primed-token')
    expect(init.credentials).toBe('include')
  })

  it('sends a GET without priming, since Django checks no CSRF token on one', async () => {
    document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await new AuthApi('https://auth.example.test', { baseFetch }).session()
    expect(baseFetch).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['config', () => [], 'GET', '/v0/browser/config', undefined],
    ['completeMfaChallenge', () => ['123456'], 'POST', '/v0/browser/auth/2fa/authenticate', { code: '123456' }],
    ['passkeyLoginOptions', () => [], 'GET', '/v0/browser/auth/webauthn/login', undefined],
    ['loginWithPasskey', () => [{ id: 'c' }], 'POST', '/v0/browser/auth/webauthn/login', { credential: { id: 'c' } }],
    ['webauthnChallengeOptions', () => [], 'GET', '/v0/browser/auth/webauthn/authenticate', undefined],
    [
      'completeWebauthnChallenge',
      () => [{ id: 'c' }],
      'POST',
      '/v0/browser/auth/webauthn/authenticate',
      { credential: { id: 'c' } },
    ],
    ['reauthenticateWithCode', () => ['123456'], 'POST', '/v0/browser/auth/2fa/reauthenticate', { code: '123456' }],
    [
      'requestReauthenticationCode',
      () => [{ email: 'a@example.test' }],
      'POST',
      '/v0/browser/auth/reauthenticate/code/request',
      { email: 'a@example.test' },
    ],
    [
      'confirmReauthenticationCode',
      () => ['AB12CD'],
      'POST',
      '/v0/browser/auth/reauthenticate/code/confirm',
      { code: 'AB12CD' },
    ],
    ['webauthnReauthenticationOptions', () => [], 'GET', '/v0/browser/auth/webauthn/reauthenticate', undefined],
    [
      'reauthenticateWithWebauthn',
      () => [{ id: 'c' }],
      'POST',
      '/v0/browser/auth/webauthn/reauthenticate',
      { credential: { id: 'c' } },
    ],
    ['authenticators', () => [], 'GET', '/v0/browser/account/authenticators', undefined],
    ['totpStatus', () => [], 'GET', '/v0/browser/account/authenticators/totp', undefined],
    ['activateTotp', () => ['654321'], 'POST', '/v0/browser/account/authenticators/totp', { code: '654321' }],
    ['deactivateTotp', () => [], 'DELETE', '/v0/browser/account/authenticators/totp', undefined],
    ['recoveryCodes', () => [], 'GET', '/v0/browser/account/authenticators/recovery-codes', undefined],
    ['regenerateRecoveryCodes', () => [], 'POST', '/v0/browser/account/authenticators/recovery-codes', undefined],
    ['webauthnCreationOptions', () => [], 'GET', '/v0/browser/account/authenticators/webauthn', undefined],
    [
      'webauthnCreationOptions',
      () => [true],
      'GET',
      '/v0/browser/account/authenticators/webauthn?passwordless=',
      undefined,
    ],
    [
      'addWebauthn',
      () => [{ id: 'c' }, 'Laptop'],
      'POST',
      '/v0/browser/account/authenticators/webauthn',
      { credential: { id: 'c' }, name: 'Laptop' },
    ],
{% if cookiecutter.invitations != "excluded" %}    ['awaitedEmailCode', () => [], 'GET', '/v0/browser/auth/email/verify', undefined],
    ['resendEmailCode', () => [], 'POST', '/v0/browser/auth/email/verify/resend', undefined],
{% endif %}    ['removeWebauthn', () => [[7]], 'DELETE', '/v0/browser/account/authenticators/webauthn', { authenticators: [7] }],
  ] as const)('%s calls %s %s', async (method, args, verb, path, body) => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new AuthApi('https://auth.example.test', { baseFetch, cookieHeader: 'csrftoken=t' })
    await (api[method] as (...rest: unknown[]) => Promise<unknown>)(...args())
    const [request] = baseFetch.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe(verb)
    expect(request.url).toBe(`https://auth.example.test${path}`)
    expect(body === undefined ? null : await request.json()).toEqual(body ?? null)
  })

  it('tells its gate of each act a proof is asked for, and of nothing else, sending none it refuses', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const gate = vi.fn((operation: string): void => {
      if (operation.startsWith('DELETE')) throw new Error(operation)
    })
    const api = new AuthApi('https://auth.example.test', { baseFetch, cookieHeader: 'csrftoken=t', gate })

    await api.emails()
    await api.addEmail('a@b.cd')
    await api.resendEmailVerification('a@b.cd')
    await api.makeEmailPrimary('a@b.cd')
    await expect(api.endSessions([1])).rejects.toThrow('DELETE /v0/browser/auth/sessions')
    await expect(api.removeEmail('a@b.cd')).rejects.toThrow('DELETE /v0/browser/account/email')
{%- if cookiecutter.phone != "excluded" %}
    await api.changePhone('+14155550123')
    await api.forgetNewPhone()
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    await expect(api.disconnectProvider('google', '1')).rejects.toThrow('DELETE /v0/browser/account/providers')
{%- endif %}

    expect(gate.mock.calls.map(([operation]) => operation)).toEqual([
      'POST /v0/browser/account/email',
      'PATCH /v0/browser/account/email',
      'DELETE /v0/browser/auth/sessions',
      'DELETE /v0/browser/account/email',
{%- if cookiecutter.phone != "excluded" %}
      'POST /v0/browser/account/phone',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
      'DELETE /v0/browser/account/providers',
{%- endif %}
    ])
    expect(baseFetch).toHaveBeenCalledTimes({% if cookiecutter.phone != "excluded" %}6{% else %}4{% endif %})
  })
})
