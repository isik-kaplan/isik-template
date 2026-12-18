import { InvitedAsNotice } from '@/components/app-invitations/InvitedAsNotice'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
const config = vi.hoisted(() => ({ CONFIG: { INVITATIONS: { ENABLED: true } } }))
vi.mock('@/config/public', () => config)
const carriedInvitation = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ carriedInvitation }) }))

describe('InvitedAsNotice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    config.CONFIG.INVITATIONS.ENABLED = true
  })

  it('names the address an invitation needs', async () => {
    carriedInvitation.mockResolvedValue({ data: { carried: true, email: 'new@x.test' } })

    render(<>{await InvitedAsNotice()}</>)

    expect(screen.getByText('Your invitation was sent to new@x.test. Sign up with that address.')).toBeTruthy()
  })

  it.each([{ data: { carried: true, email: null } }, { data: { carried: false, email: null } }, { data: undefined }])(
    'says nothing when no address is needed',
    async (answer) => {
      carriedInvitation.mockResolvedValue(answer)

      expect(await InvitedAsNotice()).toBeNull()
    }
  )

  it('asks nothing while invitations are off', async () => {
    config.CONFIG.INVITATIONS.ENABLED = false

    expect(await InvitedAsNotice()).toBeNull()
    expect(carriedInvitation).not.toHaveBeenCalled()
  })
})
