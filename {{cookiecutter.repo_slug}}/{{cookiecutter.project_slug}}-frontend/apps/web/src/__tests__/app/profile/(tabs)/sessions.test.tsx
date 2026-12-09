import ProfileSessionsPage from '@/app/profile/(tabs)/sessions/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const sessions = vi.fn()
const AuthApi = vi.hoisted(() => vi.fn())
vi.mock('@{{ cookiecutter.repo_slug }}/auth-api', () => ({ AuthApi }))
AuthApi.mockImplementation(() => ({ sessions }))

let cookieHeader: string | undefined = 'sessionid=abc123'
vi.mock('next/headers', () => ({
  headers: async () => {
    const init: Record<string, string> = { host: 'test-project.test' }
    if (cookieHeader !== undefined) init.cookie = cookieHeader
    return new Headers(init)
  },
}))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'test-project.test' } }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
{%- if cookiecutter.impersonation != "excluded" %}
const supportSessions = vi.fn(async () => ({ data: [] as unknown[] }))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ supportSessions }) }))
{%- endif %}

describe('ProfileSessionsPage', () => {
  it("renders the visitor's sessions", async () => {
    sessions.mockResolvedValue({
      data: { data: [{ id: 1, is_current: true, ip: '127.0.0.1', user_agent: '', created_at: 1700000000 }] },
    })

    render(await ProfileSessionsPage())

    expect(screen.getByText(/127\.0\.0\.1/)).toBeTruthy()
  })

  it('renders an empty list when the backend returns no data', async () => {
    sessions.mockResolvedValue({ data: undefined })
{%- if cookiecutter.impersonation != "excluded" %}
    supportSessions.mockResolvedValueOnce({ data: undefined as unknown as unknown[] })
{%- endif %}

    const { container } = render(await ProfileSessionsPage())

    expect(container.querySelectorAll('li')).toHaveLength(0)
    expect(screen.queryByRole('region', { name: 'Support sessions' })).toBeNull()
  })

  it('builds the AuthApi client from the request origin, forwarding the incoming cookie header', async () => {
    sessions.mockResolvedValue({ data: undefined })

    render(await ProfileSessionsPage())

    expect(AuthApi).toHaveBeenCalledWith('http://auth.test-project.test', {
      cookieHeader: 'sessionid=abc123',
      baseFetch: expect.any(Function),
    })
  })

  it('defaults cookieHeader to undefined when the request carries no cookie', async () => {
    sessions.mockResolvedValue({ data: undefined })
    cookieHeader = undefined

    render(await ProfileSessionsPage())

    expect(AuthApi).toHaveBeenCalledWith('http://auth.test-project.test', {
      cookieHeader: undefined,
      baseFetch: expect.any(Function),
    })
    cookieHeader = 'sessionid=abc123'
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('marks the session support is signed in as them in, and lists every support session', async () => {
    sessions.mockResolvedValue({
      data: { data: [{ id: 7, is_current: true, ip: '10.0.0.1', user_agent: '', created_at: 1700000000 }] },
    })
    supportSessions.mockResolvedValueOnce({
      data: [
        { id: 's1', impersonator_label: 'Alice', session: 7, created_at: '2026-12-01T10:00:00Z', ended_at: null },
        {
          id: 's0',
          impersonator_label: 'Carol',
          session: null,
          created_at: '2026-11-01T10:00:00Z',
          ended_at: '2026-11-01T11:00:00Z',
        },
      ],
    })

    render(await ProfileSessionsPage())

    expect(screen.getByText('Support session by Alice')).toBeTruthy()
    const panel = screen.getByRole('region', { name: 'Support sessions' })
    expect(panel.textContent).toContain('Alice')
    expect(panel.textContent).toContain('Carol')
    expect(panel.textContent).toContain('Going on now')
  })
{%- endif %}
})
