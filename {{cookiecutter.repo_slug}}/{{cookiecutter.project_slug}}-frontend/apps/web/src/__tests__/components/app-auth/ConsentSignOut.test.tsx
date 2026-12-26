import { ConsentSignOut } from '@/components/app-auth/ConsentSignOut'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const order: string[] = []
const logout = vi.fn(async () => {
  order.push('logout')
  return {}
})
vi.mock('@/lib/browserPush', () => ({ forgetBrowserPush: async () => order.push('forget') }))
vi.mock('@{{ cookiecutter.repo_slug }}/auth-api', () => ({
  AuthApi: class {
    logout = logout
  },
}))
vi.mock('@/lib/authOrigin', () => ({ authOrigin: () => 'https://auth.x.test' }))
const broadcastSessionCleared = vi.fn()
vi.mock('@/lib/sessionChannel', () => ({ broadcastSessionCleared: () => broadcastSessionCleared() }))
{%- if cookiecutter.offline != "excluded" %}
const offline = vi.hoisted(() => ({ copy: null as unknown, letGo: vi.fn(async (_options?: object) => true) }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline }))
{%- endif %}
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

describe('ConsentSignOut', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    order.length = 0
  })

  it('signs this account out and asks again for whoever signs in next', async () => {
    render(<ConsentSignOut name="alice" authorizeUrl="https://auth.x.test/o/authorize/?client_id=c" />)

    expect(screen.getByText(/Not alice\?/).textContent).toBe('Not alice? Sign in as somebody else')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in as somebody else' }))

    // Forgetting this browser needs the session still alive.
    expect(order).toEqual(['forget', 'logout'])
    expect(broadcastSessionCleared).toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith(
      `/auth/login?next=${encodeURIComponent('https://auth.x.test/o/authorize/?client_id=c')}`
    )
  })
{%- if cookiecutter.offline != "excluded" %}

  it('changes nothing when they would rather keep what waits on the device', async () => {
    offline.letGo.mockResolvedValueOnce(false)
    render(<ConsentSignOut name="alice" authorizeUrl="https://auth.x.test/o/authorize/" />)
    await userEvent.click(screen.getByRole('button', { name: 'Sign in as somebody else' }))

    expect(order).toEqual([])
    expect(push).not.toHaveBeenCalled()
  })
{%- endif %}
})
