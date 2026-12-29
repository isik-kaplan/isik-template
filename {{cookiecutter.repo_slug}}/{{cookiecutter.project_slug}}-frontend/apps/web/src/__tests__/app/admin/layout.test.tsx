import AdminLayout from '@/app/admin/layout'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({ requireSession: () => requireSession(), getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'admin.example.test' }),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@/config/public', () => ({
  CONFIG: {
{%- if cookiecutter.__attachments != "excluded" %}
    ATTACHMENTS: { ENABLED: true },
{%- endif %}
    LEGAL_DOCUMENTS: { ENABLED: true },
    DOMAIN: 'example.test',
    PERSONAL_ACCESS_TOKENS: { ENABLED: true },
{%- if cookiecutter.invitations != "excluded" %}
    INVITATIONS: { ENABLED: true },
{%- endif %}
    IMPERSONATION: { ENABLED: true },
    WEBHOOKS: { ENABLED: true },
    BILLING: { ENABLED: true },
  },
}))
vi.mock('@/lib/sessionChannel', () => ({ LOGIN_PATH: '/auth/login', onSessionCleared: () => () => {} }))
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('@/lib/photoUrl', () => ({
  photoUrl: async (photo?: string) => photo && `http://api.example.test${photo}`,
}))
{%- endif %}
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))
const DashboardShell = vi.fn(({ children }: { children: React.ReactNode }) => <main>{children}</main>)
vi.mock('@/components/app/DashboardShell', () => ({ DashboardShell: (props: never) => DashboardShell(props) }))

const shell = () => DashboardShell.mock.calls[0][0] as unknown as Record<string, unknown>
const nav = (items: { href: string; label: string; icon: React.ReactElement; group: string }[]) =>
  items.map(({ href, label, icon, group }) => [href, label, (icon.type as { displayName?: string }).displayName, group])

describe('AdminLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requires a session, then lists the parts of the admin and the way back to the app', async () => {
    me.mockResolvedValue({
{%- if cookiecutter.profile_photo != "excluded" %}
      data: {
        is_staff: true,
        is_superuser: true,
        permissions: [],
        username: 'jane',
        applications_on: true,
        photo: '/photo?v=1',
      },
{%- else %}
      data: { is_staff: true, is_superuser: true, permissions: [], username: 'jane', applications_on: true },
{%- endif %}
    })

    render(await AdminLayout({ children: <p>content</p> }))

    expect(requireSession).toHaveBeenCalledOnce()
    const props = shell()
    expect(nav(props.navItems as never)).toEqual([
      ['/people', 'People', 'Users', 'People'],
      ['/groups', 'Groups', 'UsersRound', 'People'],
      ['/labels', 'Labels', 'Tag', 'People'],
{%- if cookiecutter.invitations != "excluded" %}
      ['/invitations', 'Invitations', 'MailPlus', 'People'],
      ['/join-links', 'Join links', 'Link', 'People'],
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
      ['/support-sessions', 'Support sessions', 'Headset', 'People'],
{%- endif %}
      ['/features', 'Features', 'Sparkles', 'Access'],
{%- if cookiecutter.oauth_provider != "excluded" %}
      ['/app-approvals', 'App approvals', 'AppWindow', 'Access'],
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
      ['/tokens', 'Tokens', 'KeyRound', 'Access'],
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
      ['/documents', 'Legal documents', 'FileText', 'Content'],
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
      ['/attachments', 'Attachments', 'Images', 'Content'],
      ['/libraries', 'Libraries', 'Library', 'Content'],
{%- endif %}
      ['/notifications', 'Notifications', 'Bell', 'Content'],
      ['/announcements', 'Announcements', 'Megaphone', 'Content'],
      ['/scheduled-tasks', 'Scheduled tasks', 'CalendarClock', 'System'],
      ['/task-runs', 'Task runs', 'History', 'System'],
      ['/tasks', 'Tasks', 'ListChecks', 'System'],
{%- if cookiecutter.webhooks != "excluded" %}
      ['/webhooks', 'Webhooks', 'Webhook', 'System'],
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
      ['/store-events', 'Store events', 'Receipt', 'System'],
{%- endif %}
      ['/email-domains', 'Email domains', 'AtSign', 'System'],
    ])
    // Settings sit apart, in the sidebar's footer.
    expect(nav([props.settings as never])).toEqual([['/settings', 'Site settings', 'Settings', 'System']])
    expect(props.app).toEqual({ href: 'http://example.test', label: 'Back to the app' })
    expect(props.profileHref).toBe('http://example.test/profile')
    expect(props).toMatchObject({
      brandName: '{{ cookiecutter.project_name }}',
      segment: 'Admin',
      userName: 'jane',
{%- if cookiecutter.profile_photo != "excluded" %}
      photo: 'http://api.example.test/photo?v=1',
{%- endif %}
      labels: { navigation: 'Admin', toggleSidebar: 'Toggle the sidebar', account: 'Your account' },
      sidebarOpen: true,
      sidebarFolded: [],
    })
    expect(screen.getByText('content')).toBeTruthy()
  })

  it.each([
    ['nobody asking', undefined],
    ['somebody with no part of it to see', { is_staff: false, is_superuser: false, permissions: [] }],
  ])('is not found for %s', async (_case, data) => {
    me.mockResolvedValue({ data })

    await expect(AdminLayout({ children: null })).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
