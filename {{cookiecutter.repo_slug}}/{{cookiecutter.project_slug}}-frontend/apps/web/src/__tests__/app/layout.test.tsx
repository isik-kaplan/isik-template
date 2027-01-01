import RootLayout, { metadata } from '@/app/layout'

import { render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const getSession = vi.fn()
vi.mock('@/lib/getSession', () => ({
  getSession: (...args: unknown[]) => getSession(...args),
  getLanguage: async () => 'en',
  getSessionState: async () => ({ language: 'en', offeredLanguages: ['en'] }),
}))
vi.mock('@/app/monkeypatches', () => ({ default: () => <div data-testid="monkeypatches" /> }))
const CONFIG = vi.hoisted(() => ({
  DOMAIN: 'example.test',
  LEGAL_DOCUMENTS: { ENABLED: true },
  MFA: { ENABLED: true },
  ANALYTICS: { TOOL: 'none', SITE: '', HOST: '' },
}))
vi.mock('@/config/public', () => ({
  PublicConfigScript: () => <div data-testid="public-config-script" />,
  CONFIG,
}))
vi.mock('@/components/app-legal/SiteAnalytics', () => ({
  SiteAnalytics: ({ analytics }: { analytics: { tool: string; site: string } | null }) => (
    <p data-testid="analytics">{analytics ? `${analytics.tool} for ${analytics.site}` : 'nothing'}</p>
  ),
}))
vi.mock('@/components/app-legal/CookieCard', () => ({
  CookieCard: ({ items, asks }: { items: { name: string }[]; asks: boolean }) => (
    <p data-testid="cookie-card" data-asks={asks}>
      {items.map(({ name }) => name).join()}
    </p>
  ),
}))
const theme = vi.hoisted(() => ({ cssVars: { light: {} as Record<string, string>, dark: {} } }))
vi.mock('@{{ cookiecutter.repo_slug }}/brand/theme.json', () => ({ default: theme }))
vi.mock('@/components/app-auth/SecondFactorBanner', () => ({
  SecondFactorBanner: () => <p data-testid="second-factor-banner" />,
}))
vi.mock('@/components/app-auth/RefusedEmailBanner', () => ({
  RefusedEmailBanner: ({ email }: { email: string }) => <p data-testid="refused-email-banner">{email}</p>,
}))
vi.mock('@/components/app-auth/AgeBanner', () => ({
  AgeBanner: ({ due }: { due: string }) => <p data-testid="age-banner">{due}</p>,
}))
{%- if cookiecutter.legal_documents != "excluded" %}
vi.mock('@/components/app-legal/AgreementGate', () => ({
  AgreementGate: ({ children }: { children: React.ReactNode }) => <div data-testid="agreement-gate">{children}</div>,
}))
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
vi.mock('@/components/app/OfflineProvider', () => ({
  OfflineProvider: ({ days, children }: { days?: number | null; children: React.ReactNode }) => (
    <div data-testid="offline" data-days={String(days)}>
      {children}
    </div>
  ),
}))
{%- endif %}
const host = vi.fn(() => 'example.test')
const page = vi.hoisted(() => ({ current: '/' as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: host(), ...(page.current === null ? {} : { 'x-page-path': page.current }) }),
  cookies: async () => ({ get: () => undefined }),
}))
{%- if cookiecutter.impersonation != "excluded" %}
const impersonating = vi.hoisted(() => ({ current: null as { name: string; by: string } | null }))
vi.mock('@/lib/impersonation', () => ({ impersonation: async () => impersonating.current }))
vi.mock('@/components/app-auth/ImpersonationBanner', () => ({
  ImpersonationBanner: (props: { impersonation: { name: string; by: string }; adminHref: string }) => (
    <p data-testid="banner">{`${props.impersonation.name} by ${props.impersonation.by}, back to ${props.adminHref}`}</p>
  ),
}))
{%- endif %}
// The footer reads the path to stay out of the profile's shell.
vi.mock('next/navigation', () => ({ usePathname: () => (page.current ?? '/').split('?')[0] }))

describe('RootLayout', () => {
  it('renders its children, wrapped in the app providers', async () => {
    getSession.mockResolvedValue({ user: { id: '1', username: 'jane', email: 'j@test.test' } })

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByText('content')).toBeTruthy()
    // React 19 hoists <head> content to the real document.head.
    expect(document.head.querySelector('[data-testid="monkeypatches"]')).toBeTruthy()
    expect(screen.getByTestId('public-config-script')).toBeTruthy()
  })

  it.each([
    ['none', 'example.test', 'false', 'sidebar_state,time_zone,theme,paintings,push-sw.js'],
    ['plausible', 'example.test', 'false', 'sidebar_state,time_zone,theme,paintings,push-sw.js'],
    ['google', 'example.test', 'true', 'sidebar_state,time_zone,theme,paintings,push-sw.js,_ga,_ga_1'],
    ['google', 'admin.example.test', undefined, undefined],
  ])('offers what there is to choose with %s on %s, asking only where Google counts', async (TOOL, at, asks, names) => {
    getSession.mockResolvedValue(null)
    host.mockReturnValueOnce(at)
    Object.assign(CONFIG.ANALYTICS, { TOOL, SITE: 'G-1' })

    render(await RootLayout({ children: <p>content</p> }))

    Object.assign(CONFIG.ANALYTICS, { TOOL: 'none', SITE: '' })
    const card = screen.queryByTestId('cookie-card')
    expect([card?.dataset.asks, card?.textContent]).toEqual([asks, names])
  })
{%- if cookiecutter.offline != "excluded" %}

  it('offers the copy on the device only to whoever may have one', async () => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test', offline_days: 30 } })

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('cookie-card').textContent).toContain('offline-copy')
  })
{%- endif %}

  it("wears the project's own colours only once it has some", async () => {
    getSession.mockResolvedValue(null)
    const styles = async () =>
      /<style>([^<]*)<\/style>/.exec(renderToStaticMarkup(await RootLayout({ children: <p>content</p> })))?.[1]
    expect(await styles()).toBeUndefined()

    vi.resetModules()
    theme.cssVars.light = { primary: '#036307' }
    const { default: Themed } = await import('@/app/layout')
    expect(renderToStaticMarkup(await Themed({ children: <p>content</p> }))).toContain('--primary:#036307')
    theme.cssVars.light = {}
  })

  it('ends every page with the footer, below the page itself', async () => {
    getSession.mockResolvedValue(null)

    render(await RootLayout({ children: <p>content</p> }))

    const footer = screen.getByRole('contentinfo')
{%- if cookiecutter.legal_documents != "excluded" %}
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy()
{%- else %}
    expect(screen.getByRole('link', { name: 'Cookies and Storage' })).toBeTruthy()
{%- endif %}
    expect(screen.getByText('content').compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('wears the app look on the app, and loads the admin fonts for the admin', async () => {
    getSession.mockResolvedValue(null)

    render(await RootLayout({ children: <p>content</p> }))

    expect(document.documentElement.hasAttribute('data-surface')).toBe(false)
    expect(document.documentElement.className).toBe('geist-font newsreader-font')
  })

  it("wears the admin's own look on admin.<domain>, with no footer under its shell", async () => {
    getSession.mockResolvedValue(null)
    host.mockReturnValueOnce('admin.example.test:8090')

    render(await RootLayout({ children: <p>content</p> }))

    expect(document.documentElement.getAttribute('data-surface')).toBe('admin')
    expect(screen.queryByRole('contentinfo')).toBeNull()
    expect(screen.getByText('content')).toBeTruthy()
  })

  it.each([
    ['/profile/details?tab=1', 'admin'],
    ['/webhooks', 'admin'],
    ['/docs/storage', 'admin'],
    ['/', null],
    ['/profilex', null],
    // A request the proxy never saw carries no path: the app's look.
    [null, null],
  ])("wears the admin's look in the profile's shell on the app, at %s", async (at, expected) => {
    getSession.mockResolvedValue(null)
    page.current = at

    render(await RootLayout({ children: <p>content</p> }))

    expect(document.documentElement.getAttribute('data-surface')).toBe(expected)
    page.current = '/'
  })

  it.each([
    ['example.test', '/', null],
    ['admin.example.test', '/', 'admin'],
    ['example.test', '/profile/details', 'admin'],
    ['admin.example.test', '/profile/details', 'admin'],
  ])("sends the look for %s at %s with the page, before the browser's own sync runs", async (at, path, expected) => {
    getSession.mockResolvedValue(null)
    host.mockReturnValueOnce(at)
    page.current = path

    const html = renderToStaticMarkup(await RootLayout({ children: <p>content</p> }))

    expect(/<html [^>]*data-surface="([^"]*)"/.exec(html)?.[1] ?? null).toBe(expected)
    page.current = '/'
  })

  it('reminds whoever is signed in of a second factor coming due, only while MFA is on', async () => {
    getSession.mockResolvedValue({ user: { id: '1', username: 'jane', email: 'j@test.test' } })
    const { unmount } = render(await RootLayout({ children: <p>content</p> }))
    expect(screen.getByTestId('second-factor-banner')).toBeTruthy()
    unmount()

    CONFIG.MFA.ENABLED = false
    render(await RootLayout({ children: <p>content</p> }))
    expect(screen.queryByTestId('second-factor-banner')).toBeNull()
    CONFIG.MFA.ENABLED = true
  })

  it.each([
    [true, 'whoever mail comes back from', { email_refused: true }, 'example.test'],
    [false, 'whoever it reaches', {}, 'example.test'],
    [false, 'nobody on the admin', { email_refused: true }, 'admin.example.test'],
  ])('says mail comes back (%s): %s', async (says, _who, fields, at) => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test', ...fields } })
    host.mockReturnValueOnce(at)

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.queryByTestId('refused-email-banner')?.textContent).toBe(says ? 'j@test.test' : undefined)
  })

  it('asks whoever owes a birth date for it, before any second factor', async () => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test', age_due: '2027-01-15' } })

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('age-banner').textContent).toBe('2027-01-15')
    expect(screen.queryByTestId('second-factor-banner')).toBeNull()
  })

{%- if cookiecutter.legal_documents != "excluded" %}
  it.each([
    [true, 'whoever is signed in', { id: '1' }, 'example.test', true],
    [true, 'somebody who owes a birth date later', { id: '1', age_due: '2027-01-15' }, 'example.test', true],
    [false, 'somebody whose birth date comes first', { id: '1', age_due: 'now' }, 'example.test', true],
    [false, 'nobody signed out', null, 'example.test', true],
    [false, 'nobody on the admin', { id: '1' }, 'admin.example.test', true],
    [false, 'nobody while there are no legal documents', { id: '1' }, 'example.test', false],
  ])('puts the legal documents to agree to before the page (%s): %s', async (asks, _who, user, at, on) => {
    getSession.mockResolvedValue(user && { user })
    host.mockReturnValueOnce(at)
    CONFIG.LEGAL_DOCUMENTS.ENABLED = on

    render(await RootLayout({ children: <p>content</p> }))

    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
    expect(screen.getByText('content')).toBeTruthy()
    expect(screen.queryByTestId('agreement-gate')?.textContent).toBe(asks ? 'content' : undefined)
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('has support signed in as somebody agree to nothing for them', async () => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test' } })
    impersonating.current = { name: 'Jane', by: 'Sam' }

    render(await RootLayout({ children: <p>content</p> }))

    impersonating.current = null
    expect(screen.queryByTestId('agreement-gate')).toBeNull()
  })
{%- endif %}
{%- endif %}

{%- if cookiecutter.offline != "excluded" %}
  it.each([
    ['as long as their session says', { id: '1', offline_days: 30 }, 'example.test', '30'],
    ['nothing while it is off', { id: '1' }, 'example.test', 'null'],
    ['nothing signed out', null, 'example.test', 'null'],
    ['the same on the admin', { id: '1', offline_days: 30 }, 'admin.example.test', '30'],
  ])('lets a device keep %s', async (_what, user, at, days) => {
    getSession.mockResolvedValue(user && { user })
    host.mockReturnValueOnce(at)

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('offline').dataset.days).toBe(days)
    expect(screen.getByTestId('offline').textContent).toContain('content')
  })
{%- endif %}
{%- if cookiecutter.offline != "excluded" and cookiecutter.impersonation != "excluded" %}

  it("keeps nothing of somebody's on support's device", async () => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test', offline_days: 30 } })
    impersonating.current = { name: 'Jane', by: 'Sam' }

    render(await RootLayout({ children: <p>content</p> }))

    impersonating.current = null
    expect(screen.getByTestId('offline').dataset.days).toBe('undefined')
  })
{%- endif %}

  it('asks nobody else', async () => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test' } })

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.queryByTestId('age-banner')).toBeNull()
    expect(screen.queryByTestId('refused-email-banner')).toBeNull()
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('asks support signed in as somebody nothing for them', async () => {
    getSession.mockResolvedValue({ user: { id: '1', email: 'j@test.test', age_due: 'now', email_refused: true } })
    impersonating.current = { name: 'Jane', by: 'Sam' }

    render(await RootLayout({ children: <p>content</p> }))

    impersonating.current = null
    expect(screen.queryByTestId('age-banner')).toBeNull()
  })
{%- endif %}

  it('reminds nobody signed out of a second factor', async () => {
    getSession.mockResolvedValue(null)

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.queryByTestId('second-factor-banner')).toBeNull()
  })

  it('counts views on the app with what is on, and says in the footer that it asks', async () => {
    getSession.mockResolvedValue(null)
    const { unmount } = render(await RootLayout({ children: <p>content</p> }))
    expect(screen.getByTestId('analytics').textContent).toBe('nothing')
    expect(screen.getByRole('contentinfo').textContent).toContain('uses only the cookies and storage it needs')
    unmount()

    Object.assign(CONFIG.ANALYTICS, { TOOL: 'google', SITE: 'G-1' })
    const google = render(await RootLayout({ children: <p>content</p> }))
    expect(screen.getByTestId('analytics').textContent).toBe('google for G-1')
    expect(screen.getByRole('contentinfo').textContent).toContain('to count visits only if you agree')
    // Above the page, so a keyboard reaches the question first.
    const following = screen.getByTestId('analytics').compareDocumentPosition(screen.getByText('content'))
    expect(following & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    google.unmount()

    CONFIG.ANALYTICS.TOOL = 'plausible'
    render(await RootLayout({ children: <p>content</p> }))
    expect(screen.getByTestId('analytics').textContent).toBe('plausible for G-1')
    expect(screen.getByRole('contentinfo').textContent).toContain('uses only the cookies and storage it needs')
    Object.assign(CONFIG.ANALYTICS, { TOOL: 'none', SITE: '' })
  })

  it('counts nobody on the admin', async () => {
    getSession.mockResolvedValue(null)
    Object.assign(CONFIG.ANALYTICS, { TOOL: 'plausible', SITE: 'example.test' })
    host.mockReturnValueOnce('admin.example.test')

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('analytics').textContent).toBe('nothing')
    Object.assign(CONFIG.ANALYTICS, { TOOL: 'none', SITE: '' })
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('counts nobody while support is signed in as somebody', async () => {
    getSession.mockResolvedValue(null)
    Object.assign(CONFIG.ANALYTICS, { TOOL: 'plausible', SITE: 'example.test' })
    impersonating.current = { name: 'Bob', by: 'Alice' }

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('analytics').textContent).toBe('nothing')
    impersonating.current = null
    Object.assign(CONFIG.ANALYTICS, { TOOL: 'none', SITE: '' })
  })
{%- endif %}

  it('sets the page title and description from this project', () => {
    expect(metadata.title).toBe('{{ cookiecutter.project_name }}')
    expect(metadata.description).toBeTruthy()
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('tells support whose account they are in, on every page, with a way back to the admin', async () => {
    getSession.mockResolvedValue({ user: { id: '1', username: 'bob', email: 'b@test.test' } })
    impersonating.current = { name: 'Bob', by: 'Alice' }

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('banner').textContent).toBe('Bob by Alice, back to http://admin.example.test')
    // Theirs to set up, not support's: no reminder while somebody else is in the account.
    expect(screen.queryByTestId('second-factor-banner')).toBeNull()
    impersonating.current = null
  })

  it('shows no banner to anybody else', async () => {
    getSession.mockResolvedValue(null)

    render(await RootLayout({ children: <p>content</p> }))

    expect(screen.queryByTestId('banner')).toBeNull()
  })
{%- endif %}
})
