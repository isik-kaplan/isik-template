import { RefusedEmailBanner } from '@/components/app-auth/RefusedEmailBanner'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const button = () => screen.getByRole('button', { name: "It's correct, try again" }) as HTMLButtonElement

function answering(status: number) {
  const sent = vi.fn(async (_request: Request) => new Response(status === 204 ? null : '{}', { status }))
  globalThis.fetch = sent as unknown as typeof fetch
  return sent
}

describe('RefusedEmailBanner', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('names the address, and leads to changing it', () => {
    render(<RefusedEmailBanner email="jane@test.test" />)

    expect(screen.getByRole('status').textContent).toContain(
      'Mail to jane@test.test comes back, so we stopped sending notices there.'
    )
    expect(screen.getByRole('link', { name: 'Change it' }).getAttribute('href')).toBe('/profile/emails')
    expect(button().disabled).toBe(false)
  })

  it('goes once they say the address is right', async () => {
    const sent = answering(204)
    render(<RefusedEmailBanner email="jane@test.test" />)

    await userEvent.click(button())

    const [request] = sent.mock.calls[0]
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/users/me/refused-email/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
    expect(toast.success).toHaveBeenCalledWith("We'll write to it again.")
    // What changed is shown already, so the page isn't read again.
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('stays when that failed, to try again', async () => {
    answering(500)
    render(<RefusedEmailBanner email="jane@test.test" />)

    await userEvent.click(button())

    expect(toast.error).toHaveBeenCalledWith('Could not do that. Try again.')
    expect(toast.success).not.toHaveBeenCalled()
    expect(button().disabled).toBe(false)
  })

  it('sends one at a time', async () => {
    globalThis.fetch = vi.fn(() => new Promise(() => undefined)) as unknown as typeof fetch
    render(<RefusedEmailBanner email="jane@test.test" />)

    await userEvent.click(button())

    expect(button().disabled).toBe(true)
  })
})
