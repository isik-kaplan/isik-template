import { RunAgainButton } from '@/components/app-admin/RunAgainButton'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const button = () => screen.getByRole('button', { name: 'Run again' }) as HTMLButtonElement

describe('RunAgainButton', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('asks the API, once per press', async () => {
    const sent = vi.fn(async (_request: Request) => new Response('{"id": "r2"}', { status: 201 }))
    globalThis.fetch = sent as unknown as typeof fetch
    render(<RunAgainButton id="r1" />)

    await userEvent.click(button())
    await userEvent.click(button())

    const [request, second] = sent.mock.calls.map(([each]) => each)
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/task-runs/r1/run-again/'])
    const keys = [request, second].map((each) => each.headers.get('Idempotency-Key'))
    expect(keys[0]).toBeTruthy()
    // Done, so the next press is a new ask.
    expect(keys[1]).not.toBe(keys[0])
    expect(toast.success).toHaveBeenCalledWith('Started again.')
    expect(router.push).toHaveBeenCalledWith('/task-runs/r2')
  })

  it('says so when it could not, and stays', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch
    render(<RunAgainButton id="r1" />)

    await userEvent.click(button())

    expect(toast.error).toHaveBeenCalledWith("It couldn't be started - try again.")
    expect([router.refresh, router.push].some((each) => each.mock.calls.length)).toBe(false)
    expect(button().disabled).toBe(false)
  })

  it('sends one at a time', async () => {
    globalThis.fetch = vi.fn(() => new Promise(() => undefined)) as unknown as typeof fetch
    render(<RunAgainButton id="r1" />)
    await userEvent.click(button())
    expect(button().disabled).toBe(true)
  })
})
