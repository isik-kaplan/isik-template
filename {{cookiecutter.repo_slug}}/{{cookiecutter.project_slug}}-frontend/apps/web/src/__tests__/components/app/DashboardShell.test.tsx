import { DashboardShell } from '@/components/app/DashboardShell'

{% if cookiecutter.profile_photo != "excluded" %}import { ResolvingImage } from '../../support/resolvingImage'
{% endif %}import { render, screen, {% if cookiecutter.profile_photo != "excluded" %}waitFor, {% endif %}within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pathname = vi.fn(() => '/people')
vi.mock('next/navigation', () => ({ usePathname: () => pathname() }))
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }))
vi.mock('@/components/app/SessionWatcher', () => ({ SessionWatcher: () => <p>watcher</p> }))
vi.mock('@/components/app-search/CommandPalette', () => ({ CommandPalette: () => <p>palette</p> }))
vi.mock('@/components/app-auth/NotificationBell', () => ({ NotificationBell: () => <p>bell</p> }))
vi.mock('@/components/app-auth/LanguageSwitcher', () => ({ LanguageSwitcher: () => <p>language</p> }))
vi.mock('@/components/app/ThemeToggle', () => ({ ThemeToggle: () => <p>theme</p> }))
vi.mock('@/components/app/PaintedPage', () => ({
  PaintedPage: ({ hangs }: { hangs: string[] }) => <p data-testid="paint">{JSON.stringify(hangs)}</p>,
}))
vi.mock('@/components/app-auth/LogoutButton', () => ({
  LogoutButton: ({ children, className }: { children: React.ReactNode; className: string }) => (
    <button type="button" aria-label="Sign out" className={className}>
      {children}
    </button>
  ),
}))

const APP = { href: 'http://example.test', label: 'Back to the app' }
const LABELS = { navigation: 'Admin', toggleSidebar: 'Toggle the sidebar', account: 'Your account' }

function shell(settings = true{% if cookiecutter.profile_photo != "excluded" %}, photo?: string{% endif %}) {
  return render(
    <DashboardShell
      brandName="Brand"
      segment="Admin"
      navItems={[
        { href: '/people', label: 'People', icon: <svg data-testid="people-icon" /> },
        { href: '/groups', label: 'Groups', icon: <svg /> },
      ]}
      settings={
        settings ? { href: '/settings', label: 'Site settings', icon: <svg data-testid="settings-icon" /> } : undefined
      }
      app={APP}
      profileHref={`${APP.href}/profile`}
      userName="Jane Doe"
{%- if cookiecutter.profile_photo != "excluded" %}
      photo={photo}
{%- endif %}
      labels={LABELS}
      sidebarOpen
    >
      <p>content</p>
    </DashboardShell>
  )
}

const lit = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.hasAttribute('data-active'))
    .map((link) => link.textContent)

describe('DashboardShell', () => {
  beforeEach(() => {
    pathname.mockReturnValue('/people')
  })

  it('tops the page with the brand, the surface, and the header controls', () => {
    const { container } = shell()

    const header = within(screen.getByRole('banner'))
    expect(header.getByText('Brand').className).toContain('font-heading')
    expect(header.getByText('Admin')).toBeTruthy()
    expect(container.querySelector('header img')?.getAttribute('src')).toBe('/icon/32')
    for (const widget of ['palette', 'bell', 'language', 'theme']) expect(header.getByText(widget)).toBeTruthy()
    // A phone has no room for the brush.
    expect(header.getByRole('button', { name: 'Paintings' }).className).toContain('max-sm:hidden')
    expect(header.getByRole('button', { name: 'Sign out' }).className).toBe('text-muted-foreground')
    const account = header.getByRole('link', { name: 'Your account' })
    expect(account.getAttribute('href')).toBe('http://example.test/profile')
    expect(account.textContent).toBe('JD')
    expect(screen.getByText('watcher')).toBeTruthy()
    expect(screen.getByText('content')).toBeTruthy()
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('shows their photo in the link to their profile, which stays named as it is', async () => {
    vi.stubGlobal('Image', ResolvingImage)
    shell(true, 'http://api.example.test/photo')

    const account = screen.getByRole('link', { name: 'Your account' })
    await waitFor(() => expect(account.querySelector('img')?.getAttribute('src')).toBe('http://api.example.test/photo'))
    expect(account.querySelector('img')?.getAttribute('alt')).toBe('')
    vi.unstubAllGlobals()
  })
{%- endif %}

  it('paints behind the page, hanging nothing in where no page was said to have room', () => {
    shell()
    expect(screen.getByTestId('paint').textContent).toBe('[]')
    expect(screen.getByTestId('paint').parentElement!.className).toBe('relative isolate flex flex-1 flex-col')
    expect(screen.getByTestId('paint').parentElement!.contains(screen.getByText('content'))).toBe(true)
  })

  it('lists the sections, the settings apart, and the way back to the app', () => {
    shell()

    const nav = within(screen.getByRole('navigation', { name: 'Admin' }))
    expect(nav.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['People', '/people'],
      ['Groups', '/groups'],
    ])
    expect(nav.getByTestId('people-icon')).toBeTruthy()
    const settings = screen.getByRole('link', { name: 'Site settings' })
    expect(settings.getAttribute('href')).toBe('/settings')
    expect(within(settings).getByTestId('settings-icon')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to the app' }).getAttribute('href')).toBe('http://example.test')
    // The top bar's trigger and the sidebar's edge.
    expect(screen.getAllByRole('button', { name: 'Toggle the sidebar' })).toHaveLength(2)
  })

  it.each([
    ['/people', ['People']],
    ['/groups/new', ['Groups']],
    ['/settings', ['Site settings']],
    ['/groupsish', []],
    ['/', []],
  ])('lights the section %s sits under, and marks it as the current page', (path, sections) => {
    pathname.mockReturnValue(path)
    shell()

    expect(lit()).toEqual(sections)
    expect(
      screen
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
        .map((link) => link.textContent)
    ).toEqual(sections)
  })

  it('sets grouped entries together under their group, in the order each group first comes', () => {
    pathname.mockReturnValue('/profile/details')
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <DashboardShell
        brandName="Brand"
        segment="Profile"
        navItems={[
          { href: '/profile/details', label: 'Details', icon: null, group: 'Account' },
          { href: '/profile/notifications', label: 'Notifications', icon: null, group: 'Preferences' },
          { href: '/profile/emails', label: 'Emails', icon: null, group: 'Account' },
          { href: '/profile/tokens', label: 'Tokens', icon: null },
        ]}
        app={APP}
        profileHref="/profile"
        userName="jane"
        labels={LABELS}
        sidebarOpen
      >
        <p>content</p>
      </DashboardShell>
    )

    const nav = screen.getByRole('navigation', { name: 'Admin' })
    expect(
      Array.from(nav.children).map((group) =>
        Array.from(group.querySelectorAll('button, a')).map((node) => node.textContent)
      )
    ).toEqual([['Account', 'Details', 'Emails'], ['Preferences', 'Notifications'], ['Tokens']])
    // Each group keyed by its own name, so React tells none apart by position.
    expect(error.mock.calls.filter(([message]) => String(message).includes('same key'))).toEqual([])
    error.mockRestore()
    expect(screen.getByRole('link', { name: 'Your account' }).getAttribute('href')).toBe('/profile')
  })

  it('starts with the groups folded that were left so, whose title says the page is among them', () => {
    pathname.mockReturnValue('/profile/details')
    render(
      <DashboardShell
        brandName="Brand"
        segment="Profile"
        navItems={[
          { href: '/profile/details', label: 'Details', icon: null, group: 'Account' },
          { href: '/profile/emails', label: 'Emails', icon: null, group: 'Account' },
          { href: '/profile/tokens', label: 'Tokens', icon: null, group: 'Developer' },
        ]}
        app={APP}
        profileHref="/profile"
        userName="jane"
        labels={LABELS}
        sidebarOpen
        sidebarFolded={['Account', 'Developer']}
      >
        <p>content</p>
      </DashboardShell>
    )

    const titles = ['Account', 'Developer'].map((name) => screen.getByRole('button', { name }))
    expect(titles.map((title) => title.getAttribute('aria-expanded'))).toEqual(['false', 'false'])
    expect(titles.map((title) => title.className.includes('text-sidebar-active-foreground'))).toEqual([true, false])
  })

  it('lights the deepest entry a page sits under, not every one above it', () => {
    pathname.mockReturnValue('/people/u1')
    render(
      <DashboardShell
        brandName="Brand"
        segment="Admin"
        navItems={[
          { href: '/people', label: 'People', icon: null },
          { href: '/people/u1', label: 'Alice', icon: null },
        ]}
        app={APP}
        profileHref={`${APP.href}/profile`}
        userName="jane"
        labels={LABELS}
        sidebarOpen={false}
      >
        <p>content</p>
      </DashboardShell>
    )

    expect(lit()).toEqual(['Alice'])
  })

  it('leaves the settings out for somebody who may not see them', () => {
    shell(false)

    expect(screen.queryByRole('link', { name: 'Site settings' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to the app' })).toBeTruthy()
  })
})
