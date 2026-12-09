import NewApplicationPage from '@/app/applications/new/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('@/components/app/PageTitle', () => ({
  PageTitle: ({
    description,
    back,
    children,
  }: {
    description?: React.ReactNode
    back?: { href: string; label: string }
    children: React.ReactNode
  }) => (
    <header>
      <h1>{children}</h1>
      <p data-testid="description">{description}</p>
      {back && <a href={back.href}>{back.label}</a>}
    </header>
  ),
}))
vi.mock('@/components/app-applications/RegisterApplication', () => ({
  RegisterApplication: ({ scopes }: { scopes: unknown }) => <p>register with {JSON.stringify(scopes)}</p>,
}))
const delegatableScopes = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ delegatableScopes }) }))

describe('NewApplicationPage', () => {
  it('registers one with what an application may ask for', async () => {
    delegatableScopes.mockResolvedValue({ data: [{ name: 'users:manage:user', label: 'Manage people' }] })

    render(await NewApplicationPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Register an app')
    expect(screen.getByRole('region', { name: 'The app' })).toBeTruthy()
    expect(screen.getByTestId('description').textContent).toBe(
      'It can sign people in once it is approved, and only ever asks each of them first.'
    )
    expect(screen.getByRole('link', { name: 'Back to your apps' }).getAttribute('href')).toBe('/applications')
    expect(screen.getByText('register with [{"name":"users:manage:user","label":"Manage people"}]')).toBeTruthy()
  })

  it('registers one asking for nothing beyond signing in when the scopes cannot be read', async () => {
    delegatableScopes.mockResolvedValue({ data: undefined })

    render(await NewApplicationPage())

    expect(screen.getByText('register with []')).toBeTruthy()
  })
})
