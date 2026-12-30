import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'

import { confirming } from '@/__tests__/support/confirming'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }))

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

    await confirming(
      screen.getByRole('button', { name: 'Revoke' }),
      "Revoke this token?Anything using it stops working at once. This can't be undone."
    )

    const request = fetchMock.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/staff-personal-access-tokens/t1/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Revoked.')
    expect(refresh).toHaveBeenCalled()
  })

  it("leaves for the list once revoked from the token's own page, which would find nothing", async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 204 }))
    render(<RevokeTokenButton id="t1" gone="/tokens" />)

    await confirming(screen.getByRole('button', { name: 'Revoke' }))

    expect(push).toHaveBeenCalledWith('/tokens')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('says so in its own words when that fails', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 }))
    render(<RevokeTokenButton id="t1" />)

    await confirming(screen.getByRole('button', { name: 'Revoke' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't revoke it - try again.")
  })
})

describe('RevokeTokenButton on the way back from proving who is revoking', () => {
  it('revokes the token it was asked for', () =>
    afterProving(async (sent) => {
      returningFrom('staff-tokens:revoke', { id: 't9' }, '/tokens')
      render(<RevokeTokenButton id="t1" />)

      await sent('DELETE', '/v0/staff-personal-access-tokens/t9/')
      await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
    }, null))
})
