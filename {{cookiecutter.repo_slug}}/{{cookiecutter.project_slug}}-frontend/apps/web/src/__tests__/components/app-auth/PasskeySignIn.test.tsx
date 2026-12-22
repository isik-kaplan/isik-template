import { PasskeySignIn } from '@/components/app-auth/PasskeySignIn'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const push = vi.fn()
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }))

const LOGIN = '/v0/browser/auth/webauthn/login'
const OPTIONS = { status: 200, data: { request_options: { publicKey: { challenge: 'aGk' } } } }
const ASSERTION = {
  id: 'credential-id',
  rawId: new Uint8Array([104, 105]).buffer,
  type: 'public-key',
  getClientExtensionResults: () => ({}),
  response: {
    clientDataJSON: new Uint8Array([104, 105]).buffer,
    authenticatorData: new Uint8Array([104, 105]).buffer,
    signature: new Uint8Array([104, 105]).buffer,
    userHandle: new Uint8Array([104, 105]).buffer,
  },
}

// Each request in turn gets the next answer.
function answering(...answers: [number, unknown][]) {
  globalThis.fetch = vi.fn(async () => {
    const [status, body] = answers.shift()!
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
}

function requests() {
  return (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map(([request]) => request as Request)
}

const button = () => screen.getByRole('button', { name: 'Log in with a passkey' })

describe('PasskeySignIn', () => {
  const originalFetch = globalThis.fetch
  const get = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    document.cookie = 'csrftoken=test-token'
    Object.defineProperty(window, 'PublicKeyCredential', { value: function () {}, configurable: true })
    Object.defineProperty(navigator, 'credentials', { value: { get }, configurable: true })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    delete (window as { PublicKeyCredential?: unknown }).PublicKeyCredential
  })

  it('signs in with a passkey alone and goes on to where they were going', async () => {
    answering([200, OPTIONS], [200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } }])
    get.mockResolvedValue(ASSERTION)
    render(<PasskeySignIn redirectTo="/next" />)

    await userEvent.click(button())

    expect(requests().map((request) => [request.method, new URL(request.url).pathname])).toEqual([
      ['GET', LOGIN],
      ['POST', LOGIN],
    ])
    expect(Array.from(new Uint8Array(get.mock.calls[0][0].publicKey.challenge))).toEqual([104, 105])
    expect((await requests()[1].json()).credential.response.signature).toBe('aGk')
    expect(push).toHaveBeenCalledWith('/next')
    expect(refresh).toHaveBeenCalled()
    // Leaving, so it stays shut rather than offering a second try.
    expect(button()).toHaveProperty('disabled', true)
  })

  it('goes on as signed in when somebody already is', async () => {
    answering([200, OPTIONS], [409, { status: 409 }])
    get.mockResolvedValue(ASSERTION)
    render(<PasskeySignIn redirectTo="/next" />)

    await userEvent.click(button())

    expect(push).toHaveBeenCalledWith('/next')
  })

  it('says so when the server knows no such passkey, or will not let its owner in', async () => {
    answering([200, OPTIONS], [401, { status: 401, data: { flows: [] }, meta: { is_authenticated: false } }])
    get.mockResolvedValue(ASSERTION)
    render(<PasskeySignIn redirectTo="/" />)

    await userEvent.click(button())

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not log you in with that passkey.'))
    expect(push).not.toHaveBeenCalled()
  })

  it("shows the server's own reason under the button", async () => {
    answering([200, OPTIONS], [400, { status: 400, errors: [{ code: 'invalid', message: 'Not a passkey of ours.' }] }])
    get.mockResolvedValue(ASSERTION)
    render(<PasskeySignIn redirectTo="/" />)

    await userEvent.click(button())

    expect((await screen.findByText('Not a passkey of ours.')).tagName).toBe('P')
  })

  it('stays quiet when the prompt is dismissed', async () => {
    answering([200, OPTIONS])
    get.mockRejectedValue(new DOMException('cancelled', 'NotAllowedError'))
    render(<PasskeySignIn redirectTo="/" />)

    await userEvent.click(button())

    expect(requests()).toHaveLength(1)
    expect(toast.error).not.toHaveBeenCalled()
    // No reason, so nothing under the button.
    expect(document.querySelector('p')).toBeNull()
  })

  it('opens no prompt when the challenge cannot be had', async () => {
    answering([404, { status: 404 }])
    render(<PasskeySignIn redirectTo="/" />)

    await userEvent.click(button())

    expect(get).not.toHaveBeenCalled()
  })

  it('says to wait, and opens no prompt, when asked too often', async () => {
    answering([429, { status: 429 }])
    render(<PasskeySignIn redirectTo="/" />)

    await userEvent.click(button())

    expect(await screen.findByText('Too many requests. Wait a moment, then try again.')).toBeTruthy()
    expect(get).not.toHaveBeenCalled()
  })

  it('clears an old reason as the next try starts', async () => {
    answering([429, { status: 429 }], [404, { status: 404 }])
    render(<PasskeySignIn redirectTo="/" />)
    await userEvent.click(button())
    await screen.findByText('Too many requests. Wait a moment, then try again.')

    await userEvent.click(button())

    expect(screen.queryByText('Too many requests. Wait a moment, then try again.')).toBeNull()
  })

  it('is not offered in a browser that has no passkeys', () => {
    delete (window as { PublicKeyCredential?: unknown }).PublicKeyCredential
    render(<PasskeySignIn redirectTo="/" />)

    expect(screen.queryByRole('button', { name: 'Log in with a passkey' })).toBeNull()
  })
})
