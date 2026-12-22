import SiteSettingsPage from '@/app/admin/settings/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/SiteSettingsForm', () => ({
  SiteSettingsForm: ({
    settings,
    etag,
    isSuperuser,
    mayChange,
  }: {
    settings: { login_policy: string }
    etag: string
    isSuperuser: boolean
    mayChange: boolean
  }) => (
    <p>
      {settings.login_policy} at {etag}, {isSuperuser ? 'superuser' : 'staff'}, {mayChange ? 'changing' : 'reading'}
    </p>
  ),
}))
vi.mock('@/components/app-admin/SiteSwitchesForm', () => ({
  SiteSwitchesForm: ({ etag, mayChange }: { etag: string; mayChange: boolean }) => (
    <p>
      switches at {etag}, {mayChange ? 'changing' : 'reading'}
    </p>
  ),
}))
const me = vi.fn()
const siteSettings = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, siteSettings }) }))

const answered = (data: unknown) => ({ data, response: new Response(null, { headers: { ETag: '"2"' } }) })

describe('SiteSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    siteSettings.mockResolvedValue(answered({ login_policy: 'staff' }))
  })

  it('shows staff the settings as they stand, to read only', async () => {
    render(await SiteSettingsPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Site settings')
    expect(screen.getByTestId('description').textContent).toBe(
      'Settings that hold for the whole site and everyone on it.'
    )
    // The settings sit in a panel named for what they decide.
    const panel = screen.getByRole('region', { name: 'Sign-in and sign-up' })
    expect(panel.textContent).toContain('staff at "2", staff, reading')
    const switches = screen.getByRole('region', { name: 'Two-factor, deletion and apps' })
    expect(switches.textContent).toContain(
      'The server configuration decides these, or leaves them to you here. Those it decides are shown greyed out.' +
        'switches at "2", reading'
    )
  })

  it('offers them for a change, against the version read, to whoever holds the permission', async () => {
    me.mockResolvedValue({
      data: { is_staff: false, is_superuser: false, permissions: ['users:manage:site_settings'] },
    })

    render(await SiteSettingsPage())

    expect(screen.getByText('staff at "2", staff, changing')).toBeTruthy()
    expect(screen.getByText('switches at "2", changing')).toBeTruthy()
  })

  it.each([
    ['nobody asking', { data: undefined }, answered({ login_policy: 'staff' })],
    [
      'settings that could not be read',
      { data: { is_staff: true, is_superuser: true, permissions: [] } },
      answered(undefined),
    ],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }, answered({})],
  ])('is not found for %s', async (_case, asking, read) => {
    me.mockResolvedValue(asking)
    siteSettings.mockResolvedValue(read)

    await expect(SiteSettingsPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
