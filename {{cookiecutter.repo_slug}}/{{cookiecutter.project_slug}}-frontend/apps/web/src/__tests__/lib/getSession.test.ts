import { redirect, unstable_rethrow } from 'next/navigation'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const headersMock = vi.fn()
const sessionMock = vi.fn()
const requestOriginMock = vi.fn((_headers: Headers) => 'http://api.example.test')
const languagesMock = vi.fn()

vi.mock('next/headers', () => ({ headers: () => headersMock() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
// requestOrigin too, which lib/visitor.ts reads the visitor's scheme off.
vi.mock('@/lib/requestOrigin', () => ({
  fetchOrigin: (headers: Headers) => requestOriginMock(headers),
  requestOrigin: () => 'https://example.test',
}))
vi.mock('@{{ cookiecutter.repo_slug }}/auth-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AuthApi: vi.fn().mockImplementation(() => ({ session: sessionMock })),
}))

const createApiMock = vi.fn((_origin: string, _options: object) => ({ languages: languagesMock }))
vi.mock('@/lib/apiClients', () => ({ createApi: (...args: [string, object]) => createApiMock(...args) }))

async function freshGetSession() {
  vi.resetModules()
  return import('@/lib/getSession')
}

describe('getSession', () => {
  beforeEach(() => {
    headersMock.mockReturnValue(new Headers({ cookie: 'sessionid=abc' }))
    languagesMock.mockResolvedValue({ data: { offered: ['en'], default: 'en' } })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('returns the session when the backend answers with one', async () => {
    sessionMock.mockResolvedValue({ data: { data: { user: { id: '1', username: 'jane', email: 'j@test.test' } } } })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: { user: { id: '1', username: 'jane', email: 'j@test.test' } },
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
  })

  it("resolves language from the session user's own saved preference", async () => {
    sessionMock.mockResolvedValue({ data: { data: { user: { id: '1', username: 'jane', language: 'en' } } } })
    const { getLanguage } = await freshGetSession()

    expect(await getLanguage()).toBe('en')
  })

  it('resolves language from the Accept-Language header when there is no session', async () => {
    headersMock.mockReturnValue(new Headers({ cookie: 'sessionid=abc', 'accept-language': 'en' }))
    sessionMock.mockResolvedValue({ error: { data: {} } })
    const { getLanguage } = await freshGetSession()

    expect(await getLanguage()).toBe('en')
  })

  it("resolves the auth origin from the request's own headers", async () => {
    const requestHeaders = new Headers({ cookie: 'sessionid=abc' })
    headersMock.mockReturnValue(requestHeaders)
    sessionMock.mockResolvedValue({ error: { data: {} } })
    const { getSession } = await freshGetSession()

    await getSession()

    expect(requestOriginMock).toHaveBeenCalledWith(requestHeaders)
  })

  it('forwards no cookie header when the incoming request has none', async () => {
    headersMock.mockReturnValue(new Headers())
    sessionMock.mockResolvedValue({ error: { data: {} } })
    const { AuthApi } = await import('@{{ cookiecutter.repo_slug }}/auth-api')
    const { getSession } = await freshGetSession()

    await getSession()

    expect(AuthApi).toHaveBeenCalledWith('http://auth.api.example.test', {
      cookieHeader: undefined,
      baseFetch: expect.any(Function),
    })
  })

  it('forwards the real cookie header when the incoming request has one', async () => {
    headersMock.mockReturnValue(new Headers({ cookie: 'sessionid=real-cookie' }))
    sessionMock.mockResolvedValue({ error: { data: {} } })
    const { AuthApi } = await import('@{{ cookiecutter.repo_slug }}/auth-api')
    const { getSession } = await freshGetSession()

    await getSession()

    expect(AuthApi).toHaveBeenCalledWith('http://auth.api.example.test', {
      cookieHeader: 'sessionid=real-cookie',
      baseFetch: expect.any(Function),
    })
  })

  it('returns null when the backend refuses with no pending provider signup', async () => {
    sessionMock.mockResolvedValue({ error: { data: {} } })
    const { getSession } = await freshGetSession()

    expect(await getSession()).toBeNull()
  })

{%- if cookiecutter.social_login != "excluded" %}

  it('reports a pending provider signup from the refusal flows', async () => {
    sessionMock.mockResolvedValue({
      error: { data: { flows: [{ id: 'login' }, { id: 'provider_signup' }] } },
    })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: true,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
  })
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}

  it('does not report a pending provider signup for an unrelated flow', async () => {
    sessionMock.mockResolvedValue({ error: { data: { flows: [{ id: 'something_else' }] } } })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
  })
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}

  it('does not report a pending provider signup when there is no error at all', async () => {
    sessionMock.mockResolvedValue({ error: undefined })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
  })
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}

  it('does not report a pending provider signup when the refusal has no data', async () => {
    sessionMock.mockResolvedValue({ error: {} })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
  })
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}

  it('does not report a pending provider signup when the refusal has no flows', async () => {
    sessionMock.mockResolvedValue({ error: { data: {} } })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
  })
{%- endif %}

  it('reports the factors a login still owes when a second-factor challenge is pending', async () => {
    sessionMock.mockResolvedValue({
      error: { data: { flows: [{ id: 'mfa_authenticate', is_pending: true, types: ['totp', 'recovery_codes'] }] } },
    })
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: ['totp', 'recovery_codes'],
      language: 'en',
      offeredLanguages: ['en'],
    })
  })

  it('treats an unreachable backend as logged out rather than failing the render', async () => {
    sessionMock.mockRejectedValue(new Error('network down'))
    const { getSessionState } = await freshGetSession()

    expect(await getSessionState()).toEqual({
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: 'en',
      offeredLanguages: ['en'],
    })
    expect(unstable_rethrow).toHaveBeenCalled()
  })

  describe('redirectIfAuthenticated', () => {
    it('redirects to "/" by default when already logged in', async () => {
      sessionMock.mockResolvedValue({ data: { data: { user: { id: '1', username: 'jane', email: 'j@test.test' } } } })
      const { redirectIfAuthenticated } = await freshGetSession()

      await redirectIfAuthenticated()

      expect(redirect).toHaveBeenCalledWith('/')
    })

    it('redirects to the given path when already logged in', async () => {
      sessionMock.mockResolvedValue({ data: { data: { user: { id: '1', username: 'jane', email: 'j@test.test' } } } })
      const { redirectIfAuthenticated } = await freshGetSession()

      await redirectIfAuthenticated('/dashboard')

      expect(redirect).toHaveBeenCalledWith('/dashboard')
    })

    it('does not redirect when neither logged in nor pending', async () => {
      sessionMock.mockResolvedValue({ error: { data: {} } })
      const { redirectIfAuthenticated } = await freshGetSession()

      await redirectIfAuthenticated()

      expect(redirect).not.toHaveBeenCalled()
    })
{%- if cookiecutter.social_login != "excluded" %}

    it('redirects to complete-signup when a provider signup is pending', async () => {
      sessionMock.mockResolvedValue({ error: { data: { flows: [{ id: 'provider_signup' }] } } })
      const { redirectIfAuthenticated } = await freshGetSession()

      await redirectIfAuthenticated()

      expect(redirect).toHaveBeenCalledWith('/auth/complete-signup')
    })
{%- endif %}
  })

  describe('requireSession', () => {
    it('returns the session when logged in', async () => {
      sessionMock.mockResolvedValue({ data: { data: { user: { id: '1', username: 'jane', email: 'j@test.test' } } } })
      const { requireSession } = await freshGetSession()

      expect(await requireSession()).toEqual({ user: { id: '1', username: 'jane', email: 'j@test.test' } })
      expect(redirect).not.toHaveBeenCalled()
    })
{%- if cookiecutter.social_login != "excluded" %}

    it('redirects to complete-signup, not the login page, when a provider signup is pending', async () => {
      sessionMock.mockResolvedValue({ error: { data: { flows: [{ id: 'provider_signup' }] } } })
      const { requireSession } = await freshGetSession()

      await requireSession()

      expect(redirect).toHaveBeenCalledWith('/auth/complete-signup')
    })
{%- endif %}

    it('redirects to the default login path when not logged in', async () => {
      sessionMock.mockResolvedValue({ error: { data: {} } })
      const { requireSession } = await freshGetSession()

      await requireSession()

      expect(redirect).toHaveBeenCalledWith('/auth/login')
    })

    it('redirects to a given path when not logged in', async () => {
      sessionMock.mockResolvedValue({ error: { data: {} } })
      const { requireSession } = await freshGetSession()

      await requireSession('/somewhere-else')

      expect(redirect).toHaveBeenCalledWith('/somewhere-else')
    })
  })

  describe('offered languages', () => {
    it('offers only what the API offers of what this build ships, and resolves among those', async () => {
      headersMock.mockReturnValue(new Headers({ 'accept-language': 'tr, en;q=0.5' }))
      sessionMock.mockResolvedValue({ data: { data: { user: { id: '1', language: 'tr' } } } })
      languagesMock.mockResolvedValue({ data: { offered: ['en', 'xx'], default: 'en' } })
      const { getSessionState } = await freshGetSession()

      const state = await getSessionState()

      expect([state.language, state.offeredLanguages]).toEqual(['en', ['en']])
    })

    it.each([
      ['no answer', () => languagesMock.mockResolvedValue({ error: {} })],
      ['a failure', () => languagesMock.mockRejectedValue(new Error('down'))],
      ['nothing shipped', () => languagesMock.mockResolvedValue({ data: { offered: ['xx'], default: 'en' } })],
      ['an answer with no list', () => languagesMock.mockResolvedValue({ data: {} })],
    ])('offers every shipped language on %s', async (_, answer) => {
      answer()
      sessionMock.mockResolvedValue({ error: { data: {} } })
      const { languages } = await import('@/i18n/config')
      const { getSessionState } = await freshGetSession()

      expect((await getSessionState()).offeredLanguages).toEqual([...languages])
    })

    it("asks the API's own host, as the visitor", async () => {
      requestOriginMock.mockReturnValue('https://example.test')
      sessionMock.mockResolvedValue({ error: { data: {} } })
      const { getSessionState } = await freshGetSession()

      await getSessionState()

      expect(createApiMock).toHaveBeenCalledWith('https://api.example.test', { baseFetch: expect.any(Function) })
    })

    it('still offers them when the session cannot be asked', async () => {
      sessionMock.mockRejectedValue(new Error('down'))
      const { getSessionState } = await freshGetSession()

      expect((await getSessionState()).offeredLanguages).toEqual(['en'])
    })
  })
})
