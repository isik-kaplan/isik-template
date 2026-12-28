import { ImpersonationBanner } from '@/components/app-auth/ImpersonationBanner'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const IMPERSONATION = { name: 'Bob', by: 'Alice' }

function answering(status: number, body?: unknown) {
  const sent = vi.fn<typeof fetch>(
    async () =>
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
  )
  globalThis.fetch = sent
  return sent
}

describe('ImpersonationBanner', () => {
  const originalFetch = globalThis.fetch
  const originalLocation = window.location

  beforeEach(() => {
    vi.clearAllMocks()
    document.cookie = 'csrftoken=token'
    Object.defineProperty(window, 'location', { value: { href: '', origin: originalLocation.origin }, writable: true })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it('says whose account this is and who is recorded, fixed in view', () => {
    render(<ImpersonationBanner impersonation={IMPERSONATION} adminHref="https://admin.example.test" />)

    const banner = screen.getByRole('status')
    expect(banner.textContent).toContain(
      "You're signed in as Bob, for support. Everything you change is recorded as Alice."
    )
    expect(banner.className).toContain('fixed')
  })

  it('stops under a key of its own and goes back to the person in the admin', async () => {
    const sent = answering(200, { user: 'u2' })
    render(<ImpersonationBanner impersonation={IMPERSONATION} adminHref="https://admin.example.test" />)

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))

    const request = sent.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/impersonation/current/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(window.location.href).toBe('https://admin.example.test/people/u2')
    // Leaving, so it can't be pressed again meanwhile.
    expect(screen.getByRole('button', { name: 'Stop' }).hasAttribute('disabled')).toBe(true)
  })

  it('says so and lets them try again when stopping fails', async () => {
    answering(500, { detail: 'down' })
    render(<ImpersonationBanner impersonation={IMPERSONATION} adminHref="https://admin.example.test" />)

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't stop - try again.")
    expect(window.location.href).toBe('')
    expect(screen.getByRole('button', { name: 'Stop' }).hasAttribute('disabled')).toBe(false)
  })

  it('holds the button while it stops', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))) as typeof fetch
    render(<ImpersonationBanner impersonation={IMPERSONATION} adminHref="https://admin.example.test" />)

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))

    expect(screen.getByRole('button', { name: 'Stop' }).hasAttribute('disabled')).toBe(true)
    await act(async () => answer(new Response(null, { status: 500 })))
  })
})
