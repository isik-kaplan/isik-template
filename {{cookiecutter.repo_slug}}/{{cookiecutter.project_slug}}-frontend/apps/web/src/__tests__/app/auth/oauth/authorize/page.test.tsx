import OAuthAuthorizePage from '@/app/auth/oauth/authorize/page'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: '{{ cookiecutter.repo_slug }}.test' }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: '{{ cookiecutter.repo_slug }}.test' } }))
const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({
  getLanguage: async () => 'en',
  requireSession: (login: string) => requireSession(login),
}))
const consentApplication = vi.fn()
const delegatableScopes = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ consentApplication, delegatableScopes }) }))
vi.mock('@/components/app-auth/ConsentSignOut', () => ({
  ConsentSignOut: ({ name, authorizeUrl }: { name: string; authorizeUrl: string }) => (
    <p>
      sign {name} out, then {authorizeUrl}
    </p>
  ),
}))

const ASKED = {
  client_id: 'the-client',
  redirect_uri: 'https://client.example.test/callback',
  response_type: 'code',
  scope: 'openid email read:everything',
  state: 'the-state',
  code_challenge: 'the-challenge',
  code_challenge_method: 'S256',
}

async function submitted(name: string) {
  HTMLFormElement.prototype.submit = vi.fn()
  document.cookie = 'csrftoken=the-token'
  await userEvent.click(screen.getByRole('button', { name }))
  const form = document.querySelector('form') as HTMLFormElement
  return { action: form.action, fields: Object.fromEntries(new FormData(form)) }
}

describe('OAuthAuthorizePage', () => {
  beforeEach(() => {
    requireSession.mockResolvedValue({ user: { username: 'al', display: 'alice' } })
    consentApplication.mockResolvedValue({ data: { name: 'Acme Notes', description: '' } })
    delegatableScopes.mockResolvedValue({ data: [] })
  })

  afterEach(() => {
    document.querySelectorAll('form').forEach((form) => form.remove())
  })

  it('is not found without an application to ask about', async () => {
    const params = { ...ASKED, client_id: undefined }
    await expect(OAuthAuthorizePage({ searchParams: Promise.resolve(params) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireSession).not.toHaveBeenCalled()
  })

  it('is not found when the server knows no such application', async () => {
    consentApplication.mockResolvedValue({ data: undefined })
    await expect(OAuthAuthorizePage({ searchParams: Promise.resolve(ASKED) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('believes the server about who asks, never its own address', async () => {
    const params = {
      ...ASKED,
      scope: 'users:manage:user',
      application_name: 'Your Bank',
      application_description: 'Entirely safe',
      scopes_descriptions: '["See nothing"]',
    }
    delegatableScopes.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(params) }))

    expect(consentApplication).toHaveBeenCalledWith('the-client')
    expect(document.querySelector('[data-slot="card-title"]')?.textContent).toBe('Sign in to Acme Notes')
    expect(screen.queryByText(/Your Bank|Entirely safe|See nothing/)).toBeNull()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Manage people'])
  })

  it('names the application and what it would see, in words', async () => {
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(ASKED) }))

    expect(document.querySelector('[data-slot="card-title"]')?.textContent).toBe('Sign in to Acme Notes')
    expect(screen.getByText(/Acme Notes wants to use your .* account\. It will be able to:/)).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Know who you are',
      'See your email address',
      'read:everything',
    ])
    expect(screen.getByText('You can take this back at any time from your profile.')).toBeTruthy()
    // Nothing said about what it does is nothing shown, not an empty line.
    expect([...document.querySelectorAll('p')].some((line) => line.textContent === '')).toBe(false)
  })

  it('allows by posting every field back to the authorize endpoint with a yes', async () => {
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(ASKED) }))

    const { action, fields } = await submitted('Allow')

    expect(action).toBe('http://auth.{{ cookiecutter.repo_slug }}.test/o/authorize/')
    expect(fields).toEqual({
      client_id: 'the-client',
      redirect_uri: 'https://client.example.test/callback',
      response_type: 'code',
      scope: 'openid email read:everything',
      state: 'the-state',
      code_challenge: 'the-challenge',
      code_challenge_method: 'S256',
      allow: 'Authorize',
      csrfmiddlewaretoken: 'the-token',
    })
  })

  it('denies by posting the same fields with no yes in them', async () => {
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(ASKED) }))

    const { fields } = await submitted('Deny')

    expect(fields.allow).toBeUndefined()
    expect(fields.client_id).toBe('the-client')
  })

  it('echoes the optional fields an application sent, and only those', async () => {
    const params = { ...ASKED, nonce: 'n', claims: '{"id_token":{}}', resource: 'https://r.test', state: undefined }
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(params) }))

    const { fields } = await submitted('Allow')

    expect(fields.nonce).toBe('n')
    expect(fields.claims).toBe('{"id_token":{}}')
    expect(fields.resource).toBe('https://r.test')
    expect('state' in fields).toBe(false)
  })

  it('reads the first of a repeated field', async () => {
    const params = { ...ASKED, client_id: ['the-client', 'other'] }
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(params) }))

    const { fields } = await submitted('Allow')

    expect(document.querySelector('[data-slot="card-title"]')?.textContent).toBe('Sign in to Acme Notes')
    expect(fields.client_id).toBe('the-client')
  })

  it('says what the application does, and shows a permission nobody words as it is', async () => {
    consentApplication.mockResolvedValue({ data: { name: 'Acme Notes', description: 'Notes about people' } })
    delegatableScopes.mockResolvedValue({ data: undefined })
    const params = { ...ASKED, scope: 'openid users:manage:user' }
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(params) }))

    expect(screen.getByText('Notes about people')).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Know who you are',
      'users:manage:user',
    ])
  })

  it('lets somebody signed in be somebody else, asked the same question again', async () => {
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve(ASKED) }))

    const again = new URLSearchParams({
      client_id: 'the-client',
      redirect_uri: 'https://client.example.test/callback',
      response_type: 'code',
      scope: 'openid email read:everything',
      state: 'the-state',
      code_challenge: 'the-challenge',
      code_challenge_method: 'S256',
    })
    const authorize = `http://auth.{{ cookiecutter.repo_slug }}.test/o/authorize/?${again.toString()}`
    expect(screen.getByText(`sign alice out, then ${authorize}`)).toBeTruthy()
    // Nobody signed in is sent to sign in, and from there back to the same question.
    expect(requireSession).toHaveBeenCalledWith(`/auth/login?next=${encodeURIComponent(authorize)}`)
  })

  it('lists nothing when no scope is asked for', async () => {
    render(await OAuthAuthorizePage({ searchParams: Promise.resolve({ ...ASKED, scope: undefined }) }))

    expect(screen.queryAllByRole('listitem')).toEqual([])
  })
})
