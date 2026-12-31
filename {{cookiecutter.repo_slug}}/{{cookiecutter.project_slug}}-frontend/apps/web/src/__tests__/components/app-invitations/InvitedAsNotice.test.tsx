import { InvitedAsNotice } from '@/components/app-invitations/InvitedAsNotice'

import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))

it.each([
  ['Boss', "You're accepting Boss's invitation, sent to new@x.test."],
  [null, "You're accepting the invitation sent to new@x.test."],
])('says whose invitation it is and which address it needs, sent by %s', async (invited_by, opening) => {
  render(await InvitedAsNotice({ invited: { email: 'new@x.test', invited_by } }))

  expect(screen.getByText(`${opening} Whichever way you sign up, it has to be with that address.`)).toBeTruthy()
})
