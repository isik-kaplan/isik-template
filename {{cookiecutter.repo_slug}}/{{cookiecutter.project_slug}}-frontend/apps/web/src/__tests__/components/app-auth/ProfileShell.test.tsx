import { isValidElement } from 'react'
import type React from 'react'

import { ProfileShell } from '@/components/app-auth/ProfileShell'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({
  getLanguage: async () => 'en',
  requireSession: async () => ({ user: { display: 'jane@example.test' } }),
}))
vi.mock('@/config/public', () => ({
  CONFIG: {
    WEBHOOKS: { ENABLED: true },
    PERSONAL_ACCESS_TOKENS: { ENABLED: true },
    MFA: { ENABLED: true },
    SOCIAL_LOGIN: { ENABLED: true, ONLY: false, PROVIDERS: ['github'], ICONS: [], ADMIN_ONLY: [] },
    ACCOUNTS: { PHONE: { ENABLED: true } },
  },
}))
let pathname = '/profile/emails'
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/lib/sidebarState', () => ({
  sidebarOpenHere: async () => false,
  sidebarFoldedHere: async () => ['Developer'],
}))
const shell = vi.fn()
vi.mock('@/components/app/DashboardShell', () => ({
  DashboardShell: (props: { children: React.ReactNode }) => {
    shell(props)
    return <div data-testid="inset">{props.children}</div>
  },
}))
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('@/lib/photoUrl', () => ({
  photoUrl: async (photo?: string) => photo && `http://api.example.test${photo}`,
}))
{%- endif %}
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))

const props = () => shell.mock.lastCall![0] as Record<string, unknown>

describe('ProfileShell', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pathname = '/profile/emails'
    me.mockResolvedValue({
      data: {
        username: 'jane',
        first_name: 'Jane',
        last_name: 'Doe',
        is_staff: false,
        permissions: [],
        applications_on: true,
      },
    })
  })

  it("lays the profile out in the dashboard's shell, its sections grouped and named, back to the app's home", async () => {
    render(await ProfileShell({ children: <p>content</p> }))

    const items = props().navItems as { href: string; label: string; group?: string }[]
    expect(items.slice(0, 4)).toEqual([
      expect.objectContaining({ href: '/profile/notifications', label: 'Notifications', group: 'Activity' }),
      expect.objectContaining({ href: '/profile/activity', label: 'Activity log', group: 'Activity' }),
      expect.objectContaining({ href: '/profile/details', label: 'Details', group: 'Account' }),
      expect.objectContaining({ href: '/profile/emails', label: 'Emails', group: 'Account' }),
    ])
    expect(items.find(({ href }) => href === '/profile/notification-settings')?.group).toBe('Preferences')
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    expect(items.find(({ href }) => href === '/profile/tokens')?.group).toBe('Developer')
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    expect(items.find(({ href }) => href === '/applications')?.label).toBe('Your apps')
{%- endif %}
    expect(props()).toMatchObject({
      segment: 'Your account',
      app: { href: '/', label: 'Back to home' },
      profileHref: '/profile',
      userName: 'Jane Doe',
      labels: { navigation: 'Your account', toggleSidebar: 'Toggle the sidebar', account: 'Your account' },
      sidebarOpen: false,
      sidebarFolded: ['Developer'],
    })
    // The page's column is centred in the space beside the sidebar.
    expect(screen.getByTestId('inset').firstElementChild!.className).toContain('mx-auto')
    // The page under the heading of the section it is in.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Emails')
    expect(screen.getByText('content')).toBeTruthy()
  })

  it('hangs a branch in where the top right is free: not beside a heading with buttons, nor on the pages of its own', async () => {
    render(await ProfileShell({ children: null }))

    const hangs = props().hangs as string[]
    expect(hangs.slice(0, 2)).toEqual(['/profile/details', '/profile/emails'])
    expect(hangs).toContain('/profile/settings')
    expect(hangs.filter((href) => !href.startsWith('/profile/'))).toEqual([])
    expect(hangs).not.toContain('/profile/notifications')
    expect(hangs).not.toContain('/profile/activity')
  })

  it("still opens while the API can't say who they are, named from the session and without what needs their rights", async () => {
    me.mockResolvedValue({ data: undefined })

    render(await ProfileShell({ children: <p>content</p> }))

    expect(props().userName).toBe('jane@example.test')
    const hrefs = (props().navItems as { href: string }[]).map(({ href }) => href)
    expect(hrefs).toContain('/profile/details')
    expect(hrefs).not.toContain('/webhooks')
    expect(screen.getByText('content')).toBeTruthy()
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('hands the top bar their photo, where they have one', async () => {
    render(await ProfileShell({ children: null }))
    expect(props().photo).toBeUndefined()

    me.mockResolvedValue({ data: { username: 'jane', permissions: [], photo: '/photo?v=1' } })
    render(await ProfileShell({ children: null }))
    expect(props().photo).toBe('http://api.example.test/photo?v=1')
  })
{%- endif %}

  it('names every section and gives each its icon', async () => {
    render(await ProfileShell({ children: null }))

    const items = props().navItems as { href: string; label: string; icon: React.ReactNode }[]
    expect(Object.fromEntries(items.map(({ href, label }) => [href, label]))).toEqual({
      '/profile/details': 'Details',
      '/profile/emails': 'Emails',
{%- if cookiecutter.phone != "excluded" %}
      '/profile/phone': 'Phone',
{%- endif %}
      '/profile/password': 'Password',
      '/profile/two-factor': 'Two-factor',
      '/profile/sessions': 'Sessions',
{%- if cookiecutter.social_login != "excluded" %}
      '/profile/connections': 'Linked accounts',
{%- endif %}
      '/profile/notifications': 'Notifications',
      '/profile/activity': 'Activity log',
      '/profile/notification-settings': 'Notification settings',
      '/profile/settings': 'Settings',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
      '/profile/tokens': 'Tokens',
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
      '/profile/applications': 'Connected apps',
      '/applications': 'Your apps',
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}
      '/webhooks': 'Webhooks',
{%- endif %}
    })
    expect(items.every(({ icon }) => isValidElement(icon))).toBe(true)
  })

  it.each(['/profile/notifications', '/profile/activity'])('leaves the heading of %s to the page', async (href) => {
    pathname = href

    render(await ProfileShell({ children: null }))

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it.each([
    ['/profile/details', 'Who you are here, and what has changed on your account.'],
    ['/profile/emails', 'The addresses you sign in with and get mail at.'],
{%- if cookiecutter.phone != "excluded" %}
    ['/profile/phone', 'The number that gets your sign-in codes by text.'],
{%- endif %}
    ['/profile/password', 'Change the password you sign in with.'],
    ['/profile/two-factor', "A second proof that it's you, asked for at sign-in."],
    ['/profile/sessions', "Where you're signed in right now."],
{%- if cookiecutter.social_login != "excluded" %}
    ['/profile/connections', 'Accounts elsewhere that you can sign in with.'],
{%- endif %}
    ['/profile/notification-settings', "What you're told, and where."],
    ['/profile/settings', 'Your own settings, and what you have access to.'],
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    ['/profile/tokens', 'Tokens that let your scripts use the API as you.'],
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['/profile/applications', "Apps you've let act for you."],
{%- endif %}
  ])('says under the heading of %s what it is for', async (href, description) => {
    pathname = href

    render(await ProfileShell({ children: null }))

    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent).toBe(description)
  })
})
