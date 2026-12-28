import { ResetSecondFactorButton } from '@/components/app-admin/ResetSecondFactorButton'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const BOB = { id: '0193d0c0-0000-7000-8000-000000000002', name: 'Bob' }

function answering(status: number, headers: Record<string, string> = {}) {
  const sent = vi.fn<typeof fetch>(
    async () => new Response('{}', { status, headers: { 'Content-Type': 'application/json', ...headers } })
  )
  globalThis.fetch = sent
  return sent
}

async function confirm() {
  await userEvent.click(screen.getByRole('button', { name: 'Reset 2FA' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Reset' }))
}

describe('ResetSecondFactorButton', () => {
  const originalFetch = globalThis.fetch
  const originalLocation = window.location

  beforeEach(() => {
    vi.clearAllMocks()
    document.cookie = 'csrftoken=token'
    Object.defineProperty(window, 'location', {
      value: { href: '', origin: originalLocation.origin, pathname: '/people/u2', search: '' },
      writable: true,
    })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it('says what resetting means before it does anything', async () => {
    const sent = answering(200)
    render(<ResetSecondFactorButton person={BOB} />)

    await userEvent.click(screen.getByRole('button', { name: 'Reset 2FA' }))
    expect(screen.getByRole('button', { name: 'Reset' }).className).toContain('bg-destructive')

    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Reset two-factor authentication for Bob?')
    expect(dialog.textContent).toContain('This removes their authenticator app, passkeys and recovery codes.')
    expect(sent).not.toHaveBeenCalled()
  })

  it('resets that person under a key, says so, and shows the page afresh', async () => {
    const sent = answering(200)
    render(<ResetSecondFactorButton person={BOB} />)

    await confirm()

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    const request = sent.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', `/v0/users/${BOB.id}/second-factor/`])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Two-factor authentication was reset for Bob.')
  })

  it('says so when refused, and leaves the dialog open to try again', async () => {
    answering(403)
    render(<ResetSecondFactorButton person={BOB} />)

    await confirm()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't reset it - try again."))
    expect(refresh).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('goes to prove it is them when the backend asks, saying nothing here', async () => {
    answering(403, { 'X-Reauthentication-Required': '1' })
    render(<ResetSecondFactorButton person={BOB} />)

    await confirm()

    await waitFor(() => expect(window.location.href).toMatch(/^\/auth\/prove\?next=%2Fpeople%2Fu2%3Fresume%3D/))
    expect(toast.error).not.toHaveBeenCalled()
  })
  it('holds the button while it works, and closes the dialog once done', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn<typeof fetch>(() => new Promise((resolve) => (answer = resolve)))
    render(<ResetSecondFactorButton person={BOB} />)

    await confirm()

    expect((screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement).disabled).toBe(true)
    answer(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('arms it to resume once the proof is given', async () => {
    answering(403, { 'X-Reauthentication-Required': '1' })
    render(<ResetSecondFactorButton person={BOB} />)

    await confirm()

    await waitFor(() => expect(window.location.href).toMatch(/^\/auth\/prove\?next=/))
    expect(JSON.parse(sessionStorage.getItem('pending-act') ?? '{}').name).toBe('second-factor:reset')
  })
})
