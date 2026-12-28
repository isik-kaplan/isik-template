import { DeleteAccountButton } from '@/components/app-admin/DeleteAccountButton'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const BOB = { id: '0193d0c0-0000-7000-8000-000000000002', name: 'Bob' }

function answering(status: number, headers: Record<string, string> = {}) {
  const body = status === 204 ? null : '{}'
  const sent = vi.fn<typeof fetch>(
    async () => new Response(body, { status, headers: { 'Content-Type': 'application/json', ...headers } })
  )
  globalThis.fetch = sent
  return sent
}

async function confirm() {
  await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Delete for good' }))
}

describe('DeleteAccountButton', () => {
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

  it.each([
    ['erase', 'Their account and everything in it are deleted now and for good, its history included.'],
    ['anonymize', 'What they did stays, under a nameless account nobody can sign in to.'],
  ] as const)('names the person and says what deleting does before it does anything: %s', async (mode, said) => {
    const sent = answering(204)
    render(<DeleteAccountButton person={BOB} mode={mode} />)

    const asks = screen.getByRole('button', { name: 'Delete account' })
    expect(asks.className).toContain('bg-destructive')
    await userEvent.click(asks)
    expect(screen.getByRole('button', { name: 'Delete for good' }).className).toContain('bg-destructive')

    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain("Delete Bob's account?")
    expect(dialog.textContent).toContain(said)
    expect(sent).not.toHaveBeenCalled()
  })

  it('deletes that person under a key, says so, and goes back to everybody', async () => {
    const sent = answering(204)
    render(<DeleteAccountButton person={BOB} mode="erase" />)

    await confirm()

    await waitFor(() => expect(push).toHaveBeenCalledWith('/people'))
    const request = sent.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', `/v0/users/${BOB.id}/account/`])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith("Bob's account was deleted.")
  })

  it('says so when refused, and leaves the dialog open to try again', async () => {
    answering(400)
    render(<DeleteAccountButton person={BOB} mode="erase" />)

    await confirm()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't delete the account - try again."))
    expect(push).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Delete for good' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('goes to prove it is them when the backend asks, saying nothing here', async () => {
    answering(403, { 'X-Reauthentication-Required': '1' })
    render(<DeleteAccountButton person={BOB} mode="anonymize" />)

    await confirm()

    await waitFor(() => expect(window.location.href).toMatch(/^\/auth\/prove\?next=%2Fpeople%2Fu2%3Fresume%3D/))
    expect(toast.error).not.toHaveBeenCalled()
  })
  it('holds the button while it works, and closes the dialog once done', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn<typeof fetch>(() => new Promise((resolve) => (answer = resolve)))
    render(<DeleteAccountButton person={BOB} mode="erase" />)

    await confirm()

    expect((screen.getByRole('button', { name: 'Delete for good' }) as HTMLButtonElement).disabled).toBe(true)
    answer(new Response(null, { status: 204, headers: { 'Content-Type': 'application/json' } }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('arms it to resume once the proof is given', async () => {
    answering(403, { 'X-Reauthentication-Required': '1' })
    render(<DeleteAccountButton person={BOB} mode="erase" />)

    await confirm()

    await waitFor(() => expect(window.location.href).toMatch(/^\/auth\/prove\?next=/))
    expect(JSON.parse(sessionStorage.getItem('pending-act') ?? '{}').name).toBe('account:delete')
  })
})
