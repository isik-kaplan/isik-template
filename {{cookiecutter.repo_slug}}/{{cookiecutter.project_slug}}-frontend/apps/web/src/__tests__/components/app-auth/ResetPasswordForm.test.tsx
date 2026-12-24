import { ResetPasswordForm } from '@/components/app-auth/ResetPasswordForm'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('ResetPasswordForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    push.mockClear()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('shows a validation error when submitted empty', async () => {
    const user = userEvent.setup()
    render(<ResetPasswordForm resetKey="abc:def" minLength={12} />)

    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(await screen.findByText('Use at least 12 characters.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('leaves a short password to the server while its minimum is unknown, showing its words', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        errors: [{ code: 'password_too_short', param: 'password', message: 'Too short.' }],
      })
    )
    const user = userEvent.setup()
    render(<ResetPasswordForm resetKey="abc:def" minLength={null} />)

    await user.type(screen.getByLabelText('New password'), 'short')
    await user.type(screen.getByLabelText('New password again'), 'short')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(await screen.findByText('Too short.')).toBeTruthy()
  })

  it('redirects home on a 200 (reset also completed a pending login)', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } })
    )
    const user = userEvent.setup()
    render(<ResetPasswordForm resetKey="abc:def" />)

    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')

    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(push).toHaveBeenCalledWith('/')
    // The screen is leaving, so the button stays shut rather than offering a second submit.
    expect(screen.getByRole('button', { name: 'Set new password' })).toHaveProperty('disabled', true)
  })

  it('redirects to login on a 401 with no errors array (valid key, separate login required)', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(401, { status: 401, data: { flows: [{ id: 'login' }] }, meta: { is_authenticated: false } })
    )
    const user = userEvent.setup()
    render(<ResetPasswordForm resetKey="abc:def" />)

    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')

    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(push).toHaveBeenCalledWith('/auth/login')
  })

  it('shows an error message on an actually invalid/expired key', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, { status: 400, errors: [{ code: 'invalid_key', message: 'That key has expired.' }] })
    )
    const user = userEvent.setup()
    render(<ResetPasswordForm resetKey="abc:def" />)

    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')

    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(await screen.findByText('That key has expired.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('sends nothing while the repeat differs, and says so beside it', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as never
    const user = userEvent.setup()
    render(<ResetPasswordForm resetKey="key-1" />)

    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')
    await user.type(screen.getByLabelText('New password again'), 'correct-horse-batery')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    // The repeat's own group, its label's: the input sits wrappers deeper.
    const repeat = screen.getByText('New password again', { selector: 'label' }).parentElement as HTMLElement
    expect(await within(repeat).findByText("The two passwords don't match.")).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
    expect((screen.getByLabelText('New password again') as HTMLInputElement).autocomplete).toBe('new-password')
  })
})
