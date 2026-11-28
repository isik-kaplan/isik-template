import MonkeyPatches from '@/app/monkeypatches'
import { authOrigin } from '@/lib/authOrigin'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const session = vi.fn().mockResolvedValue({})
const globalApi = vi.fn()

vi.mock('@/lib/monkeypatches', () => ({
  globalApi: (window: Window) => globalApi(window),
}))
vi.mock('@{{ cookiecutter.repo_slug }}/auth-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AuthApi: vi.fn().mockImplementation(() => ({ session })),
}))

describe('MonkeyPatches', () => {
  it('wires up the window-exposed API client and console switch on mount', () => {
    render(<MonkeyPatches />)

    expect(globalApi).toHaveBeenCalledWith(window)
  })

  it('primes the CSRF cookie with a client that never sends the page off to sign in', () => {
    vi.mocked(AuthApi).mockClear()
    session.mockClear()
    render(<MonkeyPatches />)

    // No baseFetch: the auto-logout one would leave a page anyone may see for the login page on a dead cookie.
    expect(AuthApi).toHaveBeenCalledWith(authOrigin())
    expect(session).toHaveBeenCalledOnce()
  })

  it('renders nothing', () => {
    const { container } = render(<MonkeyPatches />)

    expect(container.firstChild).toBeNull()
  })
})
