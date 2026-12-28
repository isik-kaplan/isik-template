import SupportSessionPage from '@/app/admin/support-sessions/[id]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { IMPERSONATION: { ENABLED: true } } }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
const me = vi.fn()
const staffSupportSession = vi.fn()
const supportSessionHistory = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, staffSupportSession, supportSessionHistory }) }))

const SESSION = {
  id: 's1',
  user: 'u1',
  person: 'ada@a.test',
  impersonator: 'u2',
  impersonator_label: 'Bob (support)',
  created_at: '2027-01-02T10:00:00Z',
  ended_at: null,
}
const STARTED = { event_id: 1, action: 'insert', changes: {}, event_created_at: '2027-01-02T10:00:00Z' }

// One of each action, so every label is read.
const ALSO = [
  { event_id: 8, action: 'update', changes: {}, event_created_at: '2027-01-01T10:00:00Z' },
  { event_id: 9, action: 'delete', changes: {}, event_created_at: '2027-01-03T10:00:00Z' },
]
const actions = () =>
  within(screen.getByRole('region', { name: 'History' }))
    .getAllByRole('row')
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

const page = () => SupportSessionPage({ params: Promise.resolve({ id: 's1' }) })
const detail = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('SupportSessionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    staffSupportSession.mockResolvedValue({ data: SESSION })
    supportSessionHistory.mockResolvedValue({ data: { results: [STARTED, ...ALSO] } })
  })

  it('shows who was signed in as whom, from when, still going, and what was recorded of it', async () => {
    render(await page())

    expect(staffSupportSession).toHaveBeenCalledWith('s1')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Support session for ada@a.test')
    expect(screen.getByRole('link', { name: 'Support sessions' }).getAttribute('href')).toBe('/support-sessions')
    expect(screen.getByRole('link', { name: 'ada@a.test' }).getAttribute('href')).toBe('/people/u1')
    expect(detail('Person')).toBe('ada@a.test')
    expect(screen.getByRole('link', { name: 'ada@a.test' }).className).toContain('font-medium')
    expect(detail('By')).toBe('Bob (support)')
    // "Started" names both the row and the history's first action.
    expect(screen.getAllByText('Started').map((each) => each.nextElementSibling?.textContent)).toContain(
      'Jan 2, 2027, 10:00 AM'
    )
    expect(detail('Ended')).toBe('Still going')
    expect(actions()).toEqual(['Started', 'Changed', 'Deleted'])
  })

  it('says when an ended one ended, and lists nothing the history did not answer', async () => {
    staffSupportSession.mockResolvedValue({ data: { ...SESSION, ended_at: '2027-01-02T11:30:00Z' } })
    supportSessionHistory.mockResolvedValue({ data: undefined })

    render(await page())

    expect(detail('Ended')).toBe('Jan 2, 2027, 11:30 AM')
    expect(screen.getByText('No changes recorded.')).toBeTruthy()
  })

  it.each([
    ['nobody asking', { data: undefined }, { data: SESSION }],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }, { data: SESSION }],
    [
      'a session that is not there',
      { data: { is_staff: true, is_superuser: false, permissions: [] } },
      { data: undefined },
    ],
  ])('is not found for %s', async (_case, asking, session) => {
    me.mockResolvedValue(asking)
    staffSupportSession.mockResolvedValue(session)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
