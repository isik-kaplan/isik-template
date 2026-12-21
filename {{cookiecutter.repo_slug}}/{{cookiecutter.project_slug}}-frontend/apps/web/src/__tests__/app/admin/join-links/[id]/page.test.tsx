import JoinLinkPage from '@/app/admin/join-links/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const config = vi.hoisted(() => ({ CONFIG: { DOMAIN: 'example.test', INVITATIONS: { ENABLED: true } } }))
vi.mock('@/config/public', () => config)
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-invitations/JoinLinkActions', () => ({
  JoinLinkActions: ({ id, used, revoked, gone }: { id: string; used: boolean; revoked: boolean; gone: string }) => (
    <span>
      act {id} {String(used)} {String(revoked)} then {gone}
    </span>
  ),
}))
vi.mock('@/components/app-invitations/JoinLinkUrl', () => ({
  JoinLinkUrl: ({ url, label }: { url: string; label: string }) => (
    <span>
      {label}: {url}
    </span>
  ),
}))
const me = vi.fn()
const joinLink = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, joinLink }) }))

const MAKER = { is_staff: false, is_superuser: false, permissions: ['invitations:issue:public_invitation'] }
const OPEN = {
  id: 'l1',
  label: 'Onboarding',
  token: 'tok1',
  is_revoked: false,
  max_uses: 5,
  redemption_count: 2,
  names_issuer: true,
  expires_at: '2027-01-02T12:00:00Z',
  issued_by_name: 'Boss',
  created_at: '2026-12-01T09:30:00Z',
}
const page = (id = 'l1') => JoinLinkPage({ params: Promise.resolve({ id }) })

const fields = () =>
  Object.fromEntries(
    [...document.querySelectorAll('.divide-y > div')].map((row) => [
      row.children[0].textContent,
      row.children[1].textContent,
    ])
  )

describe('JoinLinkPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    config.CONFIG.INVITATIONS.ENABLED = true
    me.mockResolvedValue({ data: MAKER })
    joinLink.mockResolvedValue({ data: OPEN })
  })

  it('shows where the link leads, its uses and who made it, with what may be done to it', async () => {
    render(await page('l1'))

    expect(joinLink).toHaveBeenCalledWith('l1')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Onboarding')
    expect(screen.getByRole('link', { name: 'Back to join links' }).getAttribute('href')).toBe('/join-links')
    expect(fields()).toEqual({
      // The site itself, never admin.: whoever opens it has no account there.
      Link: 'Link for Onboarding: http://example.test/auth/invitation/tok1',
      Used: '2 of 5',
      Expires: 'Jan 2, 2027, 12:00 PM',
      'Shows who made it': 'Yes',
      'Made by': 'Boss',
      Made: 'Dec 1, 2026, 9:30 AM',
    })
    expect(screen.getByText('act l1 true false then /join-links')).toBeTruthy()
  })

  it('says a revoked one is shut, with no cap, expiry or maker left', async () => {
    joinLink.mockResolvedValue({
      data: {
        ...OPEN,
        is_revoked: true,
        max_uses: null,
        redemption_count: 0,
        names_issuer: false,
        expires_at: null,
        issued_by_name: null,
      },
    })

    render(await page())

    expect(fields()).toMatchObject({
      Link: 'Revoked',
      Used: '0',
      Expires: 'Never',
      'Shows who made it': 'No',
      'Made by': 'Deleted account',
    })
    expect(screen.getByText('act l1 false true then /join-links')).toBeTruthy()
  })

  it('shows staff who may not make links the link, with nothing to do to it', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.queryByText(/^act/)).toBeNull()
  })

  it.each([
    ['nobody', { data: undefined }, { data: OPEN }],
    ['somebody who may not see join links', { data: { is_staff: false, permissions: [] } }, { data: OPEN }],
    ['a link that is gone', { data: MAKER }, { data: undefined }],
  ])('is not found for %s', async (_, asker, answer) => {
    me.mockResolvedValue(asker)
    joinLink.mockResolvedValue(answer)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
