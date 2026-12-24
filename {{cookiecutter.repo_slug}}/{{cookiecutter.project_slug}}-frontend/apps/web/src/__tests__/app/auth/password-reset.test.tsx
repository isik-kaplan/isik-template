import PasswordResetPage from '@/app/auth/password-reset/[key]/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const formProps = vi.fn()
vi.mock('@/components/app-auth/ResetPasswordForm', () => ({
  ResetPasswordForm: (props: { resetKey: string; minLength?: number | null }) => {
    formProps(props)
    return null
  },
}))
vi.mock('@/lib/signupOpen', () => ({ passwordMinLength: async () => 14 }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))
{%- if cookiecutter.social_login != "excluded" %}
const passwords = vi.hoisted(() => ({ signIn: true }))
vi.mock('@/lib/passwords', () => ({ passwordsSignIn: () => passwords.signIn }))
{%- endif %}

describe('PasswordResetPage', () => {
  it('renders the title', async () => {
    render(await PasswordResetPage({ params: Promise.resolve({ key: 'abc123' }) }))

    expect(screen.getByText('Set a new password')).toBeTruthy()
  })

  it('hands the form the decoded reset key and the shortest password the server takes', async () => {
    render(await PasswordResetPage({ params: Promise.resolve({ key: 'abc%3Adef' }) }))

    expect(formProps).toHaveBeenCalledWith({ resetKey: 'abc:def', minLength: 14 })
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('is not found when nobody signs in with a password', async () => {
    passwords.signIn = false

    await expect(PasswordResetPage({ params: Promise.resolve({ key: 'abc123' }) })).rejects.toThrow('not found')

    passwords.signIn = true
  })
{%- endif %}
})
