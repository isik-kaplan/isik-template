import { siblingOrigin } from '@/lib/hosts'
import { minimumAge, passkeySignIn, passwordMinLength, signupOpen{% if cookiecutter.phone != "excluded" %}, textsGoToLog{% endif %} } from '@/lib/signupOpen'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { afterEach, describe, expect, it, vi } from 'vitest'

const configMock = vi.fn()

vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'test-project.test' }) }))
// requestOrigin too, which lib/visitor.ts reads the visitor's scheme off.
vi.mock('@/lib/requestOrigin', () => ({
  fetchOrigin: () => 'https://test-project.test',
  requestOrigin: () => 'https://test-project.test',
}))
vi.mock('@{{ cookiecutter.repo_slug }}/auth-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AuthApi: vi.fn().mockImplementation(() => ({ config: configMock })),
}))

describe('signupOpen', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it.each([true, false])('answers what allauth says (%s)', async (open) => {
    configMock.mockResolvedValue({ data: { data: { account: { is_open_for_signup: open } } } })

    expect(await signupOpen()).toBe(open)
  })

  it("asks the auth host, as the visitor's own request would", async () => {
    configMock.mockResolvedValue({ data: { data: { account: { is_open_for_signup: true } } } })

    await signupOpen()

    expect(AuthApi).toHaveBeenCalledWith(siblingOrigin('https://test-project.test', 'auth'), {
      baseFetch: expect.any(Function),
    })
  })

  it('counts no answer as open, since allauth still refuses a closed signup', async () => {
    configMock.mockResolvedValue({ data: undefined })

    expect(await signupOpen()).toBe(true)
  })

  it('counts an unreachable backend as open too', async () => {
    configMock.mockRejectedValue(new Error('offline'))

    expect(await signupOpen()).toBe(true)
  })

  it.each([12, null])('says the shortest password the server takes, as the server does (%s)', async (length) => {
    configMock.mockResolvedValue({ data: { data: { account: { password_min_length: length } } } })

    expect(await passwordMinLength()).toBe(length)
  })

  it('knows no shortest password when an older server names none, or none answered', async () => {
    configMock.mockResolvedValue({ data: { data: { account: {} } } })
    expect(await passwordMinLength()).toBeNull()

    configMock.mockResolvedValue({ data: undefined })
    expect(await passwordMinLength()).toBeNull()

    configMock.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await passwordMinLength()).toBeNull()
  })

  it.each([
    [13, 13],
    [0, null],
    [undefined, null],
  ])('says the youngest age for an account, and none for %s', async (said, expected) => {
    configMock.mockResolvedValue({ data: { data: { account: { minimum_age: said } } } })

    expect(await minimumAge()).toBe(expected)
  })

  it('knows no age when nobody answers', async () => {
    configMock.mockResolvedValue({ data: undefined })

    expect(await minimumAge()).toBeNull()
  })

  it.each([true, false])('says whether a passkey alone signs in, as allauth does (%s)', async (on) => {
    configMock.mockResolvedValue({ data: { data: { account: {}, mfa: { passkey_login_enabled: on } } } })

    expect(await passkeySignIn()).toBe(on)
  })

  it('offers no passkey sign-in where allauth has no two-factor, or did not answer', async () => {
    configMock.mockResolvedValue({ data: { data: { account: {} } } })
    expect(await passkeySignIn()).toBe(false)

    configMock.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await passkeySignIn()).toBe(false)
  })
{%- if cookiecutter.phone != "excluded" %}

  it.each([
    [{ data: { data: { account: { texts_go_to_log: true } } } }, true],
    [{ data: { data: { account: { texts_go_to_log: false } } } }, false],
    [{ data: { data: { account: {} } } }, false],
    [{ data: undefined }, false],
  ])('says whether a texted code goes only to the log: %j', async (answer, toLog) => {
    configMock.mockResolvedValue(answer)
    expect(await textsGoToLog()).toBe(toLog)
  })
{%- endif %}
})
