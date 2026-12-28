import { RemovePersonPhotoButton } from '@/components/app-admin/RemovePersonPhotoButton'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.example.test' }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const BOB = { id: 'u2', name: 'Bob' }

function answering(status: number) {
  const sent = vi.fn<typeof fetch>(async () => new Response(status === 204 ? null : '{}', { status }))
  globalThis.fetch = sent
  return sent
}

async function confirm() {
  render(<RemovePersonPhotoButton person={BOB} etag={'"v1"'} />)
  await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Remove' }))
}

describe('RemovePersonPhotoButton', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('says what it means before it does anything', async () => {
    const sent = answering(204)
    render(<RemovePersonPhotoButton person={BOB} etag={'"v1"'} />)

    await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(screen.getByRole('button', { name: 'Remove' }).className).toContain('bg-destructive')

    const dialog = await screen.findByRole('dialog', { name: "Remove Bob's photo?" })
    expect(dialog.textContent).toContain("They're shown without a photo until they add another one.")
    expect(sent).not.toHaveBeenCalled()
  })

  it('removes it against the version the page showed, says so, and shows the page afresh', async () => {
    const sent = answering(204)

    await confirm()

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    const request = sent.mock.calls[0][0] as Request
    expect([request.method, request.url]).toEqual(['DELETE', 'http://api.example.test/v0/users/u2/photo/'])
    expect(request.headers.get('If-Match')).toBe('"v1"')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith("Bob's photo was removed.")
    expect(toast.error).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('shows the account afresh when it was changed since, to look at before removing anything', async () => {
    answering(412)

    await confirm()

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(toast.error).toHaveBeenCalledWith(
      'This account was changed since you opened it. Here it is now - try again.'
    )
    expect(toast.success).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it.each([
    ['refused', () => answering(403)],
    ['never answered', () => (globalThis.fetch = vi.fn(async () => Promise.reject(new TypeError('offline'))))],
  ])('says it could not when %s, and stays open to try again', async (_case, answer) => {
    answer()

    await confirm()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't remove it - try again."))
    expect(refresh).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Remove' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('holds the button while it works', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn<typeof fetch>(() => new Promise((resolve) => (answer = resolve)))

    await confirm()

    expect((screen.getByRole('button', { name: 'Remove' }) as HTMLButtonElement).disabled).toBe(true)
    answer(new Response(null, { status: 204 }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
