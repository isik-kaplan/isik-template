import SignupEmailSentPage from '@/app/auth/signup-email-sent/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
{%- if cookiecutter.invitations != "excluded" %}
const awaitedCode = vi.hoisted(() => vi.fn())
vi.mock('@/lib/invited', () => ({ awaitedCode }))
vi.mock('@/components/app-invitations/AddressCodeCard', () => ({
  AddressCodeCard: ({ awaited }: { awaited: { email: string } }) => <p>code for {awaited.email}</p>,
}))
{%- endif %}

describe('SignupEmailSentPage', () => {
  it('renders the title and body', async () => {
    render(await SignupEmailSentPage())

    expect(screen.getByText('Confirm your email')).toBeTruthy()
    expect(screen.getByText("We've sent a confirmation link to your email address.")).toBeTruthy()
  })
{%- if cookiecutter.invitations != "excluded" %}

  it('asks for the code instead while an invited address waits for one', async () => {
    awaitedCode.mockResolvedValueOnce({ email: 'new@x.test', invited_by: null })

    render(await SignupEmailSentPage())

    expect(document.body.textContent).toBe('code for new@x.test')
  })
{%- endif %}
})
