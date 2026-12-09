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
          name: 'account_changed',
          label: 'Changes to your account',
          description: 'Password and email changes.',
          channels: { inbox: 'mandatory', email: 'default_on', webhook: 'default_off', push: 'never' },
        },
        { name: 'bare', label: 'bare', description: '', channels: {} },
      ],
    })
  })

  it('lists each kind with what it is and who gets it on each channel', async () => {
    render(await NotificationPoliciesPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Notifications')
    expect(screen.getByTestId('description').textContent).toBe(
      "Every kind of notification and who gets it on each channel. They're declared in code, so this is read only."
    )
    expect(screen.getByRole('region', { name: 'Notifications' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Kind', 'Channels'])
    const rows = screen.getAllByRole('row').slice(1)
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
    expect(bare.querySelectorAll('span')).toHaveLength(2)
  })

  it('says so when no kind is declared, or the backend answers nothing', async () => {
    noticeKindPolicies.mockResolvedValue({ data: undefined })

    render(await NotificationPoliciesPage())

    expect(screen.getByText('No kinds are declared.')).toBeTruthy()
  })

  it('is not found for somebody not staff', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(NotificationPoliciesPage()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(NotificationPoliciesPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
