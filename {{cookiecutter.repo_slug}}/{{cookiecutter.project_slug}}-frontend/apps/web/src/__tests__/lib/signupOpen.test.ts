import { siblingOrigin } from '@/lib/hosts'
import { signupOpen } from '@/lib/signupOpen'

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
})
