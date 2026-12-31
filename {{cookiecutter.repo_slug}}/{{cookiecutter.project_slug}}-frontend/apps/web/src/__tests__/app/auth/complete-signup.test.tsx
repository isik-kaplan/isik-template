import CompleteSignupPage from '@/app/auth/complete-signup/page'

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pendingProviderSignup = vi.fn()
const AuthApi = vi.hoisted(() => vi.fn())
// Pinned: the form's fields follow the generated requirement.
vi.mock('@/config/names', () => ({ nameRequirement: () => 'username_with_optional_full' }))
vi.mock('@{{ cookiecutter.repo_slug }}/auth-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  AuthApi,
}))
// session() too: getLanguage(), via the unmocked sUseTranslation, constructs its own AuthApi.
AuthApi.mockImplementation(() => ({ pendingProviderSignup, session: vi.fn().mockResolvedValue({}) }))

// The request's host below is only taken as this deployment's origin when it is the configured domain.
vi.mock('@/config/public', () => ({
  CONFIG: { LEGAL_DOCUMENTS: { ENABLED: true }, DOMAIN: 'test-project.test', ACCOUNTS: { PHONE: { ENABLED: true } } },
}))

{%- if cookiecutter.invitations != "excluded" %}
const invited = vi.hoisted(() => ({ as: undefined as { email: string } | undefined }))
vi.mock('@/lib/invited', () => ({ invitedAs: async () => invited.as }))
{%- endif %}
let cookieHeader: string | undefined = 'sessionid=abc123'
const age = vi.hoisted(() => ({ minimum: null as number | null }))
vi.mock('@/lib/signupOpen', () => ({ passwordMinLength: async () => 14, minimumAge: async () => age.minimum }))
vi.mock('next/headers', () => ({
  headers: async () => {
    const init: Record<string, string> = { host: 'test-project.test' }
    if (cookieHeader !== undefined) init.cookie = cookieHeader
    return new Headers(init)
  },
}))
// redirect() throws in real Next.js, and the page has no `return` after calling it.
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`)
  },
  useRouter: () => ({ push: vi.fn() }),
}))

describe('CompleteSignupPage', () => {
  // AuthApi's call history is shared, so an earlier test's call could satisfy toHaveBeenCalledWith.
  beforeEach(() => AuthApi.mockClear())

  it('renders the form with the pending signup data when there is one', async () => {
    pendingProviderSignup.mockResolvedValue({
      data: { data: { user: { email: 'jane@example.test', username: 'jane' } } },
    })

    render(await CompleteSignupPage())

    expect(screen.getByText('Finish setting up your account')).toBeTruthy()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('jane')
    expect(screen.getByText(/signed in as jane@example\.test/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Finish signing up' }))
    expect(await screen.findByText('Use at least 14 characters.')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Date of birth' })).toBeNull()
  })

{% if cookiecutter.invitations != "excluded" %}  it('signs up with the invited address where the provider puts another one first', async () => {
    invited.as = { email: 'work@example.test' }
    pendingProviderSignup.mockResolvedValue({ data: { data: { user: { email: 'jane@example.test' } } } })

    render(await CompleteSignupPage())
    invited.as = undefined

    expect(screen.getByText(/signed in as work@example\.test/i)).toBeTruthy()
  })

{% endif %}  it('asks for a birth date while the server does', async () => {
    age.minimum = 13
    pendingProviderSignup.mockResolvedValue({ data: { data: { user: { email: 'jane@example.test' } } } })

    render(await CompleteSignupPage())

    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    age.minimum = null
  })
{%- if cookiecutter.legal_documents != "excluded" %}

  it('says finishing a social signup is agreeing to the legal documents', async () => {
    pendingProviderSignup.mockResolvedValue({
      data: { data: { user: { email: 'jane@example.test', username: 'jane' } } },
    })

    render(await CompleteSignupPage())

    expect(screen.getByText(/By continuing, you agree to the/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Privacy Policy/ }).getAttribute('href')).toBe('/docs/legal/privacy-policy')
  })
{%- endif %}

  it('redirects to login when there is no pending signup', async () => {
    pendingProviderSignup.mockResolvedValue({ data: undefined })

    await expect(CompleteSignupPage()).rejects.toThrow('REDIRECT:/auth/login')
  })

  it('builds the AuthApi client from the request origin, forwarding the incoming cookie header', async () => {
    pendingProviderSignup.mockResolvedValue({ data: undefined })

    await expect(CompleteSignupPage()).rejects.toThrow('REDIRECT:/auth/login')

    expect(AuthApi).toHaveBeenCalledWith('http://auth.test-project.test', {
      cookieHeader: 'sessionid=abc123',
      baseFetch: expect.any(Function),
    })
  })

  it('defaults cookieHeader to undefined when the request carries no cookie', async () => {
    pendingProviderSignup.mockResolvedValue({ data: undefined })
    cookieHeader = undefined

    await expect(CompleteSignupPage()).rejects.toThrow('REDIRECT:/auth/login')

    expect(AuthApi).toHaveBeenCalledWith('http://auth.test-project.test', {
      cookieHeader: undefined,
      baseFetch: expect.any(Function),
    })
    cookieHeader = 'sessionid=abc123'
  })
})
