import { ChangePasswordForm } from '@/components/app-auth/ChangePasswordForm'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('ChangePasswordForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('starts both fields empty', () => {
    render(<ChangePasswordForm />)

    expect((screen.getByLabelText('Current password') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('')
  })

  it('shows the exact validation message for an empty current password', async () => {
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')

    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByText('Enter your password.')).toBeTruthy()
    expect(screen.queryByText('Use at least 12 characters.')).toBeNull()
  })

  it('shows the exact validation message for a too-short new password', async () => {
    const user = userEvent.setup()
    render(<ChangePasswordForm minLength={12} />)

    await user.type(screen.getByLabelText('Current password'), 'old-password')
    await user.type(screen.getByLabelText('New password'), 'short')
    await user.type(screen.getByLabelText('New password again'), 'short')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByText('Use at least 12 characters.')).toBeTruthy()
    expect(screen.queryByText('Enter your password.')).toBeNull()
  })

  it('leaves a short password to the server while its minimum is unknown, showing its words', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        errors: [{ code: 'password_too_short', param: 'new_password', message: 'Too short.' }],
      })
    )
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('Current password'), 'old-password')
    await user.type(screen.getByLabelText('New password'), 'short')
    await user.type(screen.getByLabelText('New password again'), 'short')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByText('Too short.')).toBeTruthy()
  })

  it('shows a success toast and clears the form on success', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse(200, { status: 200 })
    )
    globalThis.fetch = fetchMock as never
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('Current password'), 'old-password')
    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')
    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(toast.success).toHaveBeenCalledWith('Password changed.')
    // allauth is sent the two fields it asks for, never the repeat.
    // After the CSRF token's GET, the one POST.
    const posted = fetchMock.mock.calls.map((call) => new Request(...call)).find((sent) => sent.method === 'POST')!
    expect(await posted.json()).toEqual({
      current_password: 'old-password',
      new_password: 'correct-horse-battery',
    })
    expect((screen.getByLabelText('Current password') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('New password again') as HTMLInputElement).value).toBe('')
  })

  it('shows a server error message when the current password is wrong, and no new-password error', async () => {
    // allauth's field name, which the form's state key must match.
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        errors: [{ code: 'enter_current_password', param: 'current_password', message: 'Wrong password.' }],
      })
    )
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('Current password'), 'wrong')
    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')
    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByText('Wrong password.')).toBeTruthy()
    expect(toast.success).not.toHaveBeenCalled()
    const newPasswordGroup = screen.getByLabelText('New password').closest('div') as HTMLElement
    expect(newPasswordGroup.querySelector('.text-destructive')).toBeNull()
  })

  it('shows a refusal that names no field beneath the form', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, { status: 400, errors: [{ code: 'too_many', message: 'Slow down.' }] })
    )
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('Current password'), 'wrong')
    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')
    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByText('Slow down.')).toBeTruthy()
  })

  it('falls back to a generic error message when the response has no errors array', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, { status: 400 }))
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('Current password'), 'wrong')
    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')
    await user.type(screen.getByLabelText('New password again'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not change your password.'))
  })

  it('sends nothing while the repeat differs, and says so beside it', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as never
    const user = userEvent.setup()
    render(<ChangePasswordForm />)

    await user.type(screen.getByLabelText('Current password'), 'old-password')
    await user.type(screen.getByLabelText('New password'), 'correct-horse-battery')
    await user.type(screen.getByLabelText('New password again'), 'correct-horse-batery')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    // The repeat's own group, its label's: the input sits wrappers deeper.
    const repeat = screen.getByText('New password again', { selector: 'label' }).parentElement as HTMLElement
    expect(await within(repeat).findByText("The two passwords don't match.")).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
    expect((screen.getByLabelText('New password again') as HTMLInputElement).autocomplete).toBe('new-password')
  })
})
