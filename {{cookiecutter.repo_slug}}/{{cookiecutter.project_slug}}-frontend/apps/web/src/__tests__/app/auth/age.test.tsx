import AgePage from '@/app/auth/age/page'
import TooYoungPage from '@/app/auth/too-young/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en', requireSession: () => requireSession() }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`)
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

describe('AgePage', () => {
  it('asks whoever owes it, says what being too young means here, and lets them sign out', async () => {
    requireSession.mockResolvedValue({ user: { age_due: 'now' } })

    render(await AgePage())

    expect(screen.getByText('Your date of birth')).toBeTruthy()
    expect(
      screen.getByText(
        "We need your date of birth before you go on. If you're too young for an account here, this account and everything in it will be deleted."
      )
    ).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
  })

  it('has nothing to ask anybody else', async () => {
    requireSession.mockResolvedValue({ user: {} })

    await expect(AgePage()).rejects.toThrow('REDIRECT:/')
  })
})

describe('TooYoungPage', () => {
  it('says it kindly, and leads nowhere', async () => {
    render(await TooYoungPage())

    expect(screen.getByText("You can't have an account yet")).toBeTruthy()
    expect(
      screen.getByText(
        "Thanks for telling us your date of birth. You need to be a little older to use this. You haven't done anything wrong."
      )
    ).toBeTruthy()
    expect(
      screen.getByText("We haven't kept what you entered. If there was an account, it has been deleted.")
    ).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
