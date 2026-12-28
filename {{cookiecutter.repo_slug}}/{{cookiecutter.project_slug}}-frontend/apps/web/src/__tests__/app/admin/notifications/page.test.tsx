import { looks } from '@/__tests__/support/looks'
import NotificationPoliciesPage from '@/app/admin/notifications/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
const me = vi.fn()
const noticeKindPolicies = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, noticeKindPolicies }) }))

describe('NotificationPoliciesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    noticeKindPolicies.mockResolvedValue({
      data: [
        {
          id: 'k1',
          name: 'account_changed',
          label: 'Changes to your account',
          description: 'Password and email changes.',
          channels: { inbox: 'mandatory', email: 'default_on', webhook: 'default_off', push: 'never' },
          source: 'trigger',
        },
        { id: 'k2', name: 'bare', label: 'bare', description: '', channels: {}, source: 'application' },
        {
          id: 'k3',
          name: 'mail_password_reset',
          label: 'Password reset',
          description: 'account/email/password_reset',
          channels: { email: 'mandatory' },
          source: 'recorded',
        },
      ],
    })
  })

  it('lists each kind with what it is and who gets it on each channel', async () => {
    render(await NotificationPoliciesPage())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Kind |  | whitespace-normal | font-medium hover:underline",
        "Channels |  | whitespace-normal | text-xs font-medium whitespace-nowrap text-secondary-foreground",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Notifications')
    expect(screen.getByTestId('description').textContent).toBe(
      'Every kind of notification and who gets it on each channel. Some can be changed: open one to see which.'
    )
    const panel = screen.getByRole('region', { name: 'Notifications' })
    expect(
      within(panel)
        .getAllByRole('columnheader')
        .map((header) => header.textContent)
    ).toEqual(['Kind', 'Channels'])
    const rows = within(panel).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole('link', { name: 'Changes to your account' }).getAttribute('href')).toBe(
      '/notifications/k1'
    )
    expect(
      within(rows[0])
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual([
      'Changes to your accountPassword and email changes.account_changed',
      'inbox: alwaysemail: on unless turned offwebhook: off unless turned onpush: never',
    ])
    // Only what everybody gets stands out; the rest is outlined.
    expect(within(rows[0]).getByText('inbox: always').className).toContain('bg-secondary')
    expect(within(rows[0]).getByText('push: never').className).toContain('border-border')
    expect(within(rows[0]).getByText('push: never').className).not.toContain('bg-secondary')
    expect(within(rows[0]).getByText('Password and email changes.').tagName).toBe('SPAN')
    // A kind without a description gets no empty line for one.
    const bare = within(rows[1]).getAllByRole('cell')[0]
    expect(bare.textContent).toBe('barebare')
    expect(bare.querySelectorAll('span')).toHaveLength(1)
  })

  it('lists the sign-in mail apart, by its template, as only recorded', async () => {
    render(await NotificationPoliciesPage())

    const panel = screen.getByRole('region', { name: 'Sign-in mail' })
    expect(within(panel).getByText(/sign-in system sends these itself/).tagName).toBe('P')
    const [row] = within(panel).getAllByRole('row').slice(1)
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['Password resetaccount/email/password_reset', 'Recorded'])
    expect(within(row).getByRole('link').getAttribute('href')).toBe('/notifications/k3')
  })

  it('says so when no kind is declared, or the backend answers nothing', async () => {
    noticeKindPolicies.mockResolvedValue({ data: undefined })

    render(await NotificationPoliciesPage())

    // Both lists, the app's and the sign-in mail's, say so.
    expect(screen.getAllByText('No kinds are declared.')).toHaveLength(2)
  })

  it('is there for a holder of the permission who is not staff', async () => {
    me.mockResolvedValue({
      data: { is_staff: false, is_superuser: false, permissions: ['notifications:manage:notice_policy'] },
    })

    render(await NotificationPoliciesPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Notifications')
  })

  it('is not found for somebody not staff', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(NotificationPoliciesPage()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(NotificationPoliciesPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
