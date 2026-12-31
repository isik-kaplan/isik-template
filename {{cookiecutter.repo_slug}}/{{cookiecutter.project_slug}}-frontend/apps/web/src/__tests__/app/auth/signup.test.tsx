{% if cookiecutter.social_login == "excluded" -%}
import SignupPage from '@/app/auth/signup/page'

import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const redirectIfAuthenticated = vi.fn()
vi.mock('@/lib/getSession', () => ({
  redirectIfAuthenticated: (...args: unknown[]) => redirectIfAuthenticated(...args),
  getLanguage: async () => 'en',
}))
vi.mock('@/config/public', () => ({
  CONFIG: {
    LEGAL_DOCUMENTS: { ENABLED: true },
    DOMAIN: 'test-project.test',
    ACCOUNTS: { NAME_REQUIREMENT: 'username_with_optional_full', PHONE: { ENABLED: true } },
  },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const signup = vi.hoisted(() => ({ open: true, age: null as number | null }))
vi.mock('@/lib/signupOpen', () => ({
  signupOpen: async () => signup.open,
  passwordMinLength: async () => 14,
  minimumAge: async () => signup.age,
}))
{%- if cookiecutter.invitations != "excluded" %}
const invited = vi.hoisted(() => ({ as: undefined as { email: string; invited_by: string } | undefined }))
vi.mock('@/lib/invited', () => ({ invitedAs: async () => invited.as }))
vi.mock('@/components/app-invitations/InvitedAsNotice', () => ({
  InvitedAsNotice: ({ invited }: { invited: { email: string } }) => <p>invited as {invited.email}</p>,
}))
{%- endif %}

describe('SignupPage', () => {
  afterEach(() => {
    document.querySelectorAll('form').forEach((form) => form.remove())
    signup.open = true
  })

  it('hands the form the shortest password the server takes', async () => {
    render(await SignupPage())

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Use at least 14 characters.')).toBeTruthy()
  })

  it('has the form ask for a birth date only while the server does', async () => {
    const { unmount } = render(await SignupPage())
    expect(screen.queryByRole('group', { name: 'Date of birth' })).toBeNull()
    unmount()

    signup.age = 13
    render(await SignupPage())
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    signup.age = null
  })

  it('is not there while signups are closed', async () => {
    signup.open = false

    await expect(SignupPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('checks whether the visitor is already logged in', async () => {
    render(await SignupPage())

    expect(redirectIfAuthenticated).toHaveBeenCalledWith()
  })

  it('renders the exact title, has-account text, and a link to log in', async () => {
    render(await SignupPage())

    expect(screen.getByRole('button', { name: 'Sign up' })).toBeTruthy()
    expect(document.querySelector('[data-slot="card-title"]')?.textContent).toBe('Sign up')
    expect(screen.getByText(/Already have an account\?/)).toBeTruthy()
    const loginLink = screen.getByRole('link', { name: 'Log in' })
    expect(loginLink.getAttribute('href')).toBe('/auth/login')
{%- if cookiecutter.invitations != "excluded" %}
    expect(screen.queryByText(/invited as/)).toBeNull()
    expect(screen.getByLabelText('Email')).toHaveProperty('readOnly', false)
{%- endif %}
  })
{%- if cookiecutter.invitations != "excluded" %}

  it('says whose invitation is being accepted, and signs up nobody but its address', async () => {
    invited.as = { email: 'new@x.test', invited_by: 'Boss' }
    render(await SignupPage())
    invited.as = undefined

    expect(screen.getByText('invited as new@x.test')).toBeTruthy()
    const email = screen.getByLabelText('Email') as HTMLInputElement
    expect([email.value, email.readOnly]).toEqual(['new@x.test', true])
  })
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

  it('says signing up is agreeing to the legal documents', async () => {
    render(await SignupPage())

    expect(screen.getByText(/By continuing, you agree to the/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Terms of Service/ }).getAttribute('href')).toBe(
      '/docs/legal/terms-of-service'
    )
    expect(screen.getByRole('link', { name: /Privacy Policy/ }).getAttribute('href')).toBe('/docs/legal/privacy-policy')
  })
{%- endif %}
})
{%- else -%}
import SignupPage from '@/app/auth/signup/page'

import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const redirectIfAuthenticated = vi.fn()
vi.mock('@/lib/getSession', () => ({
  redirectIfAuthenticated: (...args: unknown[]) => redirectIfAuthenticated(...args),
  getLanguage: async () => 'en',
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'test-project.test' }) }))
vi.mock('@/config/public', () => ({
  CONFIG: {
    LEGAL_DOCUMENTS: { ENABLED: true },
    DOMAIN: 'test-project.test',
    ACCOUNTS: { NAME_REQUIREMENT: 'username_with_optional_full', PHONE: { ENABLED: true } },
  },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/lib/socialProviders', () => ({
  signInProviders: () => [{ id: 'google', name: 'Google', icon: '', adminOnly: false }],
}))
const passwords = vi.hoisted(() => ({ signIn: true }))
vi.mock('@/lib/passwords', () => ({ passwordsSignIn: () => passwords.signIn }))
const signup = vi.hoisted(() => ({ open: true, age: null as number | null }))
vi.mock('@/lib/signupOpen', () => ({
  signupOpen: async () => signup.open,
  passwordMinLength: async () => 14,
  minimumAge: async () => signup.age,
}))
{%- if cookiecutter.invitations != "excluded" %}
const invited = vi.hoisted(() => ({ as: undefined as { email: string; invited_by: string } | undefined }))
vi.mock('@/lib/invited', () => ({ invitedAs: async () => invited.as }))
vi.mock('@/components/app-invitations/InvitedAsNotice', () => ({
  InvitedAsNotice: ({ invited }: { invited: { email: string } }) => <p>invited as {invited.email}</p>,
}))
{%- endif %}

describe('SignupPage', () => {
  afterEach(() => {
    document.querySelectorAll('form').forEach((form) => form.remove())
    passwords.signIn = true
    signup.open = true
  })

  it('offers only the providers, and no divider, when nobody signs up with a password', async () => {
    passwords.signIn = false
    render(await SignupPage())

    expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull()
    expect(screen.queryByText('Or')).toBeNull()
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/auth/login')
  })

  it('hands the form the shortest password the server takes', async () => {
    render(await SignupPage())

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Use at least 14 characters.')).toBeTruthy()
  })

  it('has the form ask for a birth date only while the server does', async () => {
    const { unmount } = render(await SignupPage())
    expect(screen.queryByRole('group', { name: 'Date of birth' })).toBeNull()
    unmount()

    signup.age = 13
    render(await SignupPage())
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    signup.age = null
  })

  it('is not there while signups are closed', async () => {
    signup.open = false

    await expect(SignupPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('checks whether the visitor is already logged in', async () => {
    render(await SignupPage())

    expect(redirectIfAuthenticated).toHaveBeenCalledWith()
  })

  it('renders the exact title, has-account text, divider text, and a link to log in', async () => {
    render(await SignupPage())

    expect(screen.getByRole('button', { name: 'Sign up' })).toBeTruthy()
    expect(document.querySelector('[data-slot="card-title"]')?.textContent).toBe('Sign up')
    expect(screen.getByText(/Already have an account\?/)).toBeTruthy()
    expect(screen.getByText('Or')).toBeTruthy()
    const loginLink = screen.getByRole('link', { name: 'Log in' })
    expect(loginLink.getAttribute('href')).toBe('/auth/login')
{%- if cookiecutter.invitations != "excluded" %}
    expect(screen.queryByText(/invited as/)).toBeNull()
    expect(screen.getByLabelText('Email')).toHaveProperty('readOnly', false)
{%- endif %}
  })
{%- if cookiecutter.invitations != "excluded" %}

  it('says whose invitation is being accepted, and signs up nobody but its address', async () => {
    invited.as = { email: 'new@x.test', invited_by: 'Boss' }
    render(await SignupPage())
    invited.as = undefined

    expect(screen.getByText('invited as new@x.test')).toBeTruthy()
    const email = screen.getByLabelText('Email') as HTMLInputElement
    expect([email.value, email.readOnly]).toEqual(['new@x.test', true])
  })
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

  it('says signing up, by either route, is agreeing to the legal documents', async () => {
    render(await SignupPage())

    expect(screen.getByText(/By continuing, you agree to the/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Terms of Service/ }).getAttribute('href')).toBe(
      '/docs/legal/terms-of-service'
    )
    expect(screen.getByRole('link', { name: /Privacy Policy/ }).getAttribute('href')).toBe('/docs/legal/privacy-policy')
  })
{%- endif %}

  it('builds the social login action and callback URL from the request origin', async () => {
    HTMLFormElement.prototype.submit = vi.fn()
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 200 }))
    const user = userEvent.setup()
    render(await SignupPage())

    await user.click(screen.getByRole('button', { name: /Continue with Google/ }))

    const forms = document.querySelectorAll('form')
    const socialForm = Array.from(forms).find((form) => form.elements.namedItem('provider'))
    expect(socialForm?.getAttribute('action')).toBe('http://auth.test-project.test/v0/browser/auth/provider/redirect')
    expect((socialForm?.elements.namedItem('callback_url') as HTMLInputElement)?.value).toBe(
      'http://test-project.test/auth/callback-complete?next=%2F'
    )
  })
})
{%- endif %}
