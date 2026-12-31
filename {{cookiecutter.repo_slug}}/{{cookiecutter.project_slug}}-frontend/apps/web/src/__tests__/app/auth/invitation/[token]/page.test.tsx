import InvitationPage from '@/app/auth/invitation/[token]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const redirectIfAuthenticated = vi.hoisted(() => vi.fn())
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en', redirectIfAuthenticated }))
vi.mock('@/components/app-invitations/InvitationAnswer', () => ({
  InvitationAnswer: ({ token, declinable }: { token: string; declinable: boolean }) => (
    <p>
      answer {token} {String(declinable)}
    </p>
  ),
}))
const invitationByToken = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ invitationByToken }) }))

const page = () => InvitationPage({ params: Promise.resolve({ token: 'tok' }) })
const PERSONAL = {
  kind: 'personal',
  email: 'new@x.test',
  strict_to_email: true,
  grants_is_staff: true,
  grants_is_superuser: false,
  grants_groups: ['Support'],
  grants_permissions: ['See everybody'],
  expires_at: '2027-01-02T12:00:00Z',
  invited_by: 'Boss',
}

const given = () => screen.getAllByRole('listitem').map((line) => line.textContent)

describe('InvitationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    invitationByToken.mockResolvedValue({ data: PERSONAL })
  })

  it('says who sent it, what it makes them and which address to use, to accept or decline', async () => {
    render(await page())

    expect(redirectIfAuthenticated).toHaveBeenCalled()
    expect(invitationByToken).toHaveBeenCalledWith('tok')
    expect(screen.getByText('Boss invited you')).toBeTruthy()
    expect(screen.getByText('You will arrive with:')).toBeTruthy()
    expect(given()).toEqual(['Staff access', 'The group Support', 'See everybody'])
    expect(screen.getByText('Sign up with new@x.test, the address it was sent to.')).toBeTruthy()
    expect(screen.getByText('It works until Jan 2, 2027.')).toBeTruthy()
    expect(screen.getByText('answer tok true')).toBeTruthy()
    const back = screen.getByRole('link')
    expect([back.textContent, back.getAttribute('href')]).toEqual(['Back to login', '/auth/login'])
  })

  it('names a superuser as one, and binds no address a loose invitation does not', async () => {
    invitationByToken.mockResolvedValue({ data: { ...PERSONAL, grants_is_superuser: true, strict_to_email: false } })

    render(await page())

    expect(given()[0]).toBe('Superuser access')
    expect(given()).toHaveLength(3)
    expect(screen.queryByText(/the address it was sent to/)).toBeNull()
  })

  it('a link names nobody unless made to, carries nothing and offers no decline', async () => {
    invitationByToken.mockResolvedValue({
      data: {
        kind: 'public',
        email: null,
        strict_to_email: false,
        grants_is_staff: false,
        grants_is_superuser: false,
        grants_groups: [],
        grants_permissions: [],
        expires_at: null,
        invited_by: null,
      },
    })

    render(await page())

    expect(screen.getByText("You're invited")).toBeTruthy()
    expect(screen.queryByText(/arrive with/)).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
    // Nothing to say is no paragraph at all, not an empty one.
    expect([...document.querySelectorAll('p')].every((paragraph) => paragraph.textContent)).toBe(true)
    expect(screen.queryByText(/works until/)).toBeNull()
    expect(screen.getByText('answer tok false')).toBeTruthy()
  })

  it('says one that is gone is gone', async () => {
    invitationByToken.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText('Invitation unavailable')).toBeTruthy()
    expect(screen.getByText(/no longer open/)).toBeTruthy()
  })
})
