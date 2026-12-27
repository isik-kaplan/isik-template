import { TryEmailAgainButton } from '@/components/app-admin/TryEmailAgainButton'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const button = () => screen.getByRole('button', { name: 'Write to it again' }) as HTMLButtonElement

describe('TryEmailAgainButton', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('writes to their address again, then reads the page again', async () => {
    const sent = vi.fn(async (_request: Request) => new Response(null, { status: 204 }))
    globalThis.fetch = sent as unknown as typeof fetch
    render(<TryEmailAgainButton person="u2" />)

    await userEvent.click(button())

    const [request] = sent.mock.calls[0]
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/users/u2/refused-email/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith("We'll write to it again.")
    expect(refresh).toHaveBeenCalledOnce()
    expect(button().disabled).toBe(false)
  })

  it('says so when it could not, and leaves the page', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch
    render(<TryEmailAgainButton person="u2" />)

    await userEvent.click(button())

    expect(toast.error).toHaveBeenCalledWith('Could not do that. Try again.')
    expect(refresh).not.toHaveBeenCalled()
    expect(button().disabled).toBe(false)
  })

  it('sends one at a time', async () => {
    globalThis.fetch = vi.fn(() => new Promise(() => undefined)) as unknown as typeof fetch
    render(<TryEmailAgainButton person="u2" />)

    await userEvent.click(button())

    expect(button().disabled).toBe(true)
  })
})
