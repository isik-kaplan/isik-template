import { ImpersonateButton } from '@/components/app-admin/ImpersonateButton'

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }))

const BOB = { id: '0193d0c0-0000-7000-8000-000000000002', name: 'Bob' }

function answering(status: number, headers: Record<string, string> = {}) {
  const sent = vi.fn<typeof fetch>(async () => new Response(null, { status, headers }))
  globalThis.fetch = sent
  return sent
}

async function confirm() {
  await userEvent.click(screen.getByRole('button', { name: 'Sign in as Bob' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Sign in as them' }))
}

describe('ImpersonateButton', () => {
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

  it('says what signing in as somebody means before it does anything', async () => {
    const sent = answering(204)
    render(<ImpersonateButton person={BOB} appHref="https://example.test" />)

    await userEvent.click(screen.getByRole('button', { name: 'Sign in as Bob' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Sign in as Bob' })).toBeTruthy()
    expect(dialog.textContent).toContain("You'll see the app as Bob does. They're told by email and in their inbox")
    expect(sent).not.toHaveBeenCalled()
  })

  it('starts for that person under a key, and lands on the app as them', async () => {
    const sent = answering(204)
    render(<ImpersonateButton person={BOB} appHref="https://example.test" />)

    await confirm()

    const request = sent.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/impersonation/'])
    expect(await request.json()).toEqual({ user: BOB.id })
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(window.location.href).toBe('https://example.test')
    // Leaving, so it can't be pressed again meanwhile.
    await userEvent.click(screen.getByRole('button', { name: 'Sign in as Bob' }))
    expect((await screen.findByRole('button', { name: 'Sign in as them' })).hasAttribute('disabled')).toBe(true)
  })

  it('says so when refused, but not when the refusal asks for proof, which has its own page', async () => {
    answering(400)
    const { unmount } = render(<ImpersonateButton person={BOB} appHref="https://example.test" />)
    await confirm()
    expect(toast.error).toHaveBeenCalledWith("Couldn't sign in as them.")
    expect(window.location.href).toBe('')
    unmount()

    vi.mocked(toast.error).mockClear()
    answering(403, { 'X-Reauthentication-Required': '1' })
    render(<ImpersonateButton person={BOB} appHref="https://example.test" />)
    await confirm()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('holds the button while it starts, and gives it back after a refusal', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn<typeof fetch>(() => new Promise((resolve) => (answer = resolve)))
    render(<ImpersonateButton person={BOB} appHref="https://example.test" />)

    await confirm()

    const button = screen.getByRole('button', { name: 'Sign in as them' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    answer(new Response(null, { status: 400 }))
    await waitFor(() => expect(button.disabled).toBe(false))
  })

  it('arms the start to resume once the proof is given', async () => {
    Object.defineProperty(window, 'location', {
      value: { href: '', origin: originalLocation.origin, pathname: '/people/u2', search: '' },
      writable: true,
    })
    answering(403, { 'X-Reauthentication-Required': '1' })
    render(<ImpersonateButton person={BOB} appHref="https://example.test" />)

    await confirm()

    await waitFor(() => expect(window.location.href).toMatch(/^\/auth\/prove\?next=/))
    expect(JSON.parse(sessionStorage.getItem('pending-act') ?? '{}').name).toBe('impersonation:start')
  })

  it('says so for a 403 that is a plain refusal, not a request for proof', async () => {
    answering(403)
    render(<ImpersonateButton person={BOB} appHref="https://example.test" />)

    await confirm()

    expect(toast.error).toHaveBeenCalledWith("Couldn't sign in as them.")
  })
})
