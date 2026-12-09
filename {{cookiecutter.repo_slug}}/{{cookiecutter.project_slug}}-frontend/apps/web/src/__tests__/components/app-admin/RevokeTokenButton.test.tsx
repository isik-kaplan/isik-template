import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

describe('RevokeTokenButton', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('revokes the token under a key, then reads the page again', async () => {
    const fetchMock = vi.fn(async (_request: RequestInfo | URL) => new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    render(<RevokeTokenButton id="t1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }))

    const request = fetchMock.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/staff-personal-access-tokens/t1/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Revoked.')
    expect(refresh).toHaveBeenCalled()
  })

  it('says so in its own words when that fails', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 }))
    render(<RevokeTokenButton id="t1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't revoke it - try again.")
  })
})
