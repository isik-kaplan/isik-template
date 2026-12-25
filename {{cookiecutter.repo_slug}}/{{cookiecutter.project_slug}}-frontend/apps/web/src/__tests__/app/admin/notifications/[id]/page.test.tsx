import NotificationKindPage from '@/app/admin/notifications/[id]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/NoticePolicyForm', () => ({
  NoticePolicyForm: ({ kind }: { kind: { name: string } }) => <p>Changes {kind.name}</p>,
}))
const me = vi.fn()
const noticeKindPolicy = vi.fn()
const noticeKindPolicyHistory = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, noticeKindPolicy, noticeKindPolicyHistory }) }))

const KIND = {
  id: 'k1',
  name: 'account_changed',
  label: 'Changes to your account',
  description: 'Password and email changes.',
  channels: { inbox: 'mandatory', email: 'default_off' },
  changeable: [] as object[],
  source: 'trigger',
}
const CHANGED = {
  event_id: 2,
  action: 'update',
  changes: { channels: [{}, {}] },
  event_created_at: '2027-01-02T10:00:00Z',
}

// One of each action, so every label is read.
const ALSO = [
  { event_id: 8, action: 'insert', changes: {}, event_created_at: '2027-01-01T10:00:00Z' },
  { event_id: 9, action: 'delete', changes: {}, event_created_at: '2027-01-03T10:00:00Z' },
]
const actions = () =>
  within(screen.getByRole('region', { name: 'History' }))
    .getAllByRole('row')
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

const page = () => NotificationKindPage({ params: Promise.resolve({ id: 'k1' }) })
const detail = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('NotificationKindPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    noticeKindPolicy.mockResolvedValue({ data: KIND })
    noticeKindPolicyHistory.mockResolvedValue({ data: [CHANGED, ...ALSO] })
  })

  it('shows who gets the kind on each channel, what writes it, and each change to its policy', async () => {
    render(await page())

    expect(noticeKindPolicy).toHaveBeenCalledWith('k1')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Changes to your account')
    expect(screen.getByTestId('description').textContent).toBe('Password and email changes.')
    expect(screen.getByRole('link', { name: 'Notifications' }).getAttribute('href')).toBe('/notifications')
    expect(detail('Name')).toBe('account_changed')
    expect(detail('Written by')).toBe('A database trigger')
    expect(detail('Channels')).toBe('inbox: alwaysemail: off unless turned on')
    const [row] = within(screen.getByRole('region', { name: 'History' })).getAllByRole('row')
    expect(within(row).getAllByRole('cell')[1].textContent).toBe('channels')
    expect(actions()).toEqual(['Changed', 'Created', 'Deleted'])
  })

  it.each([
    ['a holder of the permission, where the code allows it', ['notifications:manage:notice_policy'], true, true],
    ['nobody where the code allows nothing', ['notifications:manage:notice_policy'], false, false],
    ['nobody without the permission', [], true, false],
  ])('offers a change to %s', async (_case, permissions, changeable, offered) => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions } })
    noticeKindPolicy.mockResolvedValue({ data: { ...KIND, changeable: changeable ? [{}] : [] } })

    render(await page())

    expect(screen.queryByText('Changes account_changed') !== null).toBe(offered)
  })

  it('names the application as what writes a kind it sends itself', async () => {
    noticeKindPolicy.mockResolvedValue({ data: { ...KIND, source: 'application' } })

    render(await page())

    expect(detail('Written by')).toBe('The application')
  })

  it('shows a recorded mail by its template, only recorded, with no description over it', async () => {
    noticeKindPolicy.mockResolvedValue({
      data: { ...KIND, source: 'recorded', description: 'account/email/password_reset' },
    })
    noticeKindPolicyHistory.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.queryByTestId('description')).toBeNull()
    expect(detail('Name')).toBe('account/email/password_reset')
    expect(detail('Written by')).toBe('The sign-in system, recorded')
    expect(detail('Channels')).toBe('Recorded')
    expect(screen.getByText('No changes recorded.')).toBeTruthy()
  })

  it.each([
    ['nobody asking', { data: undefined }, { data: KIND }],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }, { data: KIND }],
    [
      'a kind that is not there',
      { data: { is_staff: true, is_superuser: false, permissions: [] } },
      { data: undefined },
    ],
  ])('is not found for %s', async (_case, asking, kind) => {
    me.mockResolvedValue(asking)
    noticeKindPolicy.mockResolvedValue(kind)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
