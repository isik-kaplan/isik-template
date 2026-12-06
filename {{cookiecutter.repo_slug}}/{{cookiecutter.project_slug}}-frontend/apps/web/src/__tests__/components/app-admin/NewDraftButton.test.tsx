import { NewDraftButton } from '@/components/app-admin/NewDraftButton'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

describe('NewDraftButton', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it.each([
    [null, { document: 'terms-of-service' }],
    [2, { document: 'terms-of-service', from_version: 2 }],
  ])('starts a draft from version %s and opens it', async (fromVersion, body) => {
    const fetchMock = vi.fn(async (_request: Request) => new Response(JSON.stringify({ id: 'v9' }), { status: 201 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    render(<NewDraftButton document="terms-of-service" fromVersion={fromVersion} />)

    await userEvent.click(screen.getByRole('button', { name: 'New draft' }))

    const request = fetchMock.mock.calls[0][0]
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/legal-document-versions/'])
    expect(await request.json()).toEqual(body)
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Draft started.')
    expect(push).toHaveBeenCalledWith('/documents/v9')
    // Held while the page it opens loads, so a second click starts no second draft.
    expect(screen.getByRole('button', { name: 'New draft' }).hasAttribute('disabled')).toBe(true)
  })

  it('says so when the draft could not be started, and stays', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 400 }))
    render(<NewDraftButton document="terms-of-service" fromVersion={null} />)

    await userEvent.click(screen.getByRole('button', { name: 'New draft' }))

    expect(toast.error).toHaveBeenCalledWith("The draft couldn't be started.")
    expect(push).not.toHaveBeenCalled()
  })
})
