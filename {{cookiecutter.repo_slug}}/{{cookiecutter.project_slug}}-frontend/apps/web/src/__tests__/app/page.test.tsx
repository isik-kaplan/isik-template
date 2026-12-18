import HomePage from '@/app/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getSession = vi.fn()
vi.mock('@/lib/getSession', () => ({
  getSession: (...args: unknown[]) => getSession(...args),
  getLanguage: async () => 'en',
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
const CONFIG = vi.hoisted(() => ({
{%- if cookiecutter.__attachments != "excluded" %}
  ATTACHMENTS: { ENABLED: true },
{%- endif %}
  OAUTH_PROVIDER: { MODE: 'approval' },
  WEBHOOKS: { ENABLED: true },
}))
vi.mock('@/config/public', () => ({ CONFIG }))
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))
const signup = vi.hoisted(() => ({ open: true }))
vi.mock('@/lib/signupOpen', () => ({ signupOpen: async () => signup.open }))

const JANE = { user: { id: '1', username: 'jd', display: 'Jane Doe', email: 'jane@test.test' } }

function asked(fields: { is_staff?: boolean; is_superuser?: boolean; permissions?: string[] } = {}) {
  me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [], ...fields } })
}

const links = () => screen.queryAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    CONFIG.OAUTH_PROVIDER.MODE = 'approval'
    CONFIG.WEBHOOKS.ENABLED = true
    signup.open = true
  })

  it('greets a logged-in visitor by their account label, with a logout button', async () => {
    getSession.mockResolvedValue(JANE)
    asked()

    render(await HomePage())

    expect(screen.getByText('Signed in as Jane Doe.')).toBeTruthy()
    // On one row with where they can go.
    expect(screen.getByRole('navigation').contains(screen.getByRole('button', { name: 'Log out' }))).toBe(true)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('{{ cookiecutter.project_name }}')
  })

  it('leads anybody signed in to their profile and their apps', async () => {
    getSession.mockResolvedValue(JANE)
    asked()

    render(await HomePage())

    expect(links()).toEqual([
      ['Your profile', '/profile'],
      ['Your apps', '/applications'],
{%- if cookiecutter.webhooks == "users" %}
      ['Webhooks', '/webhooks'],
{%- endif %}
    ])
  })

  it('leaves the apps out while there are none here', async () => {
    getSession.mockResolvedValue(JANE)
    asked({ is_superuser: true, is_staff: true })
    CONFIG.OAUTH_PROVIDER.MODE = 'off'

    render(await HomePage())

    expect(links()).toEqual([
      ['Your profile', '/profile'],
      ['Admin', '/admin'],
{%- if cookiecutter.webhooks != "excluded" %}
      ['Webhooks', '/webhooks'],
{%- endif %}
    ])
  })
{%- if cookiecutter.webhooks != "excluded" %}

  it('leaves the webhooks out while they are switched off', async () => {
    getSession.mockResolvedValue(JANE)
    asked({ is_superuser: true, is_staff: true })
    CONFIG.WEBHOOKS.ENABLED = false

    render(await HomePage())

    expect(links()).toEqual([
      ['Your profile', '/profile'],
      ['Your apps', '/applications'],
      ['Admin', '/admin'],
    ])
  })
{%- endif %}

  it('leads whoever has a part of the admin to see to it', async () => {
    getSession.mockResolvedValue(JANE)
    asked({ is_superuser: true, permissions: ['users:manage:user'] })

    render(await HomePage())

    expect(links()).toEqual([
      ['Your profile', '/profile'],
      ['Your apps', '/applications'],
      ['Admin', '/admin'],
{%- if cookiecutter.webhooks != "excluded" %}
      ['Webhooks', '/webhooks'],
{%- endif %}
    ])
  })

  it('leaves out what it could not ask the backend about', async () => {
    getSession.mockResolvedValue(JANE)
    me.mockResolvedValue({ data: undefined })

    render(await HomePage())

    expect(links()).toEqual([
      ['Your profile', '/profile'],
      ['Your apps', '/applications'],
    ])
  })

  it('offers login and signup links to an anonymous visitor', async () => {
    getSession.mockResolvedValue(null)

    render(await HomePage())

    expect(me).not.toHaveBeenCalled()

    const loginLink = screen.getByRole('link', { name: 'Log in' })
    expect(loginLink.getAttribute('href')).toBe('/auth/login')
    const signupLink = screen.getByRole('link', { name: 'Sign up' })
    expect(signupLink.getAttribute('href')).toBe('/auth/signup')
  })

  it('offers no signup while signups are closed', async () => {
    getSession.mockResolvedValue(null)
    signup.open = false

    render(await HomePage())

    expect(screen.getByRole('link', { name: 'Log in' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sign up' })).toBeNull()
  })
})
