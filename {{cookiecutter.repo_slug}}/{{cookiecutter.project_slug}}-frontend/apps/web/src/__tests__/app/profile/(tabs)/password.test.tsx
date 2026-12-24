import ProfilePasswordPage from '@/app/profile/(tabs)/password/page'

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('@/lib/signupOpen', () => ({ passwordMinLength: async () => 14 }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
{%- if cookiecutter.social_login != "excluded" %}
const passwords = vi.hoisted(() => ({ signIn: true }))
vi.mock('@/lib/passwords', () => ({ passwordsSignIn: () => passwords.signIn }))
{%- endif %}

describe('ProfilePasswordPage', () => {
  it('renders the change-password form in its own panel', async () => {
    render(await ProfilePasswordPage())

    expect(screen.getByRole('region', { name: 'Change password' }).textContent).toContain(
      "You'll need your current password."
    )
    expect(screen.getByLabelText('Current password')).toBeTruthy()
    expect(screen.getByLabelText('New password')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText('Use at least 14 characters.')).toBeTruthy()
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('is not found when nobody signs in with a password', async () => {
    passwords.signIn = false

    await expect(ProfilePasswordPage()).rejects.toThrow('not found')

    passwords.signIn = true
  })
{%- endif %}
})
