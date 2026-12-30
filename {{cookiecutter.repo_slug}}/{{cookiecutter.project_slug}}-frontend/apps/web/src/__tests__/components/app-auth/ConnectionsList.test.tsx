import { ConnectionsList } from '@/components/app-auth/ConnectionsList'

import { confirming } from '@/__tests__/support/confirming'

import { afterProving, returningFrom } from '../../support/proving'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Cookies from 'js-cookie'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

const providers = vi.hoisted(() => [
  { id: 'google', name: 'Google', icon: '' },
  { id: 'github', name: 'Github', icon: '' },
])
const replace = vi.hoisted(() => vi.fn())

vi.mock('@/lib/socialProviders', () => ({ socialProviders: () => providers }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('next/navigation', () => ({ usePathname: () => '/profile/connections', useRouter: () => ({ replace }) }))

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const googleConnection = {
  id: 1,
  provider: { id: 'google', name: 'Google' },
  uid: 'uid-1',
  display: { name: 'jane@gmail.com' },
}

describe('ConnectionsList', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    // The connect flow appends a form to document.body, which render()'s cleanup never touches.
    document.querySelectorAll('form').forEach((form) => form.remove())
  })

  it('renders one row per configured provider, connected or not', () => {
    render(
      <ConnectionsList
        initialProviders={[googleConnection]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    const [googleRow, githubRow] = screen.getAllByRole('listitem')
    expect(within(googleRow).getByText('Connected')).toBeTruthy()
    expect(within(googleRow).getByRole('button', { name: 'Disconnect' })).toBeTruthy()
    expect(googleRow.querySelector('svg')).toBeTruthy()
    // The class, not just the text, tells the two badge variants apart.
    expect(within(googleRow).getByText('Connected').className).toContain('bg-primary')
    expect(within(githubRow).getByText('Not connected')).toBeTruthy()
    expect(within(githubRow).getByText('Not connected').className).toContain('border-border')
    expect(within(googleRow).getByText('Connected').getAttribute('data-variant')).toBe('default')
    expect(within(githubRow).getByText('Not connected').getAttribute('data-variant')).toBe('outline')
    expect(within(githubRow).getByRole('button', { name: 'Connect' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Sign-in providers' }).textContent).toContain(
      'Link one to sign in with it; unlink it to stop.'
    )
  })

  it('submits the connect form with the provider, callback URL, and process fields', async () => {
    HTMLFormElement.prototype.submit = vi.fn()
    Cookies.set('csrftoken', 'abc123')
    const user = userEvent.setup()
    render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    const [googleRow] = screen.getAllByRole('listitem')
    await user.click(within(googleRow).getByRole('button', { name: 'Connect' }))

    const form = document.querySelector('form') as HTMLFormElement
    expect((form.elements.namedItem('provider') as HTMLInputElement).value).toBe('google')
    expect((form.elements.namedItem('callback_url') as HTMLInputElement).value).toBe(
      'https://example.test/profile/connections'
    )
    expect((form.elements.namedItem('process') as HTMLInputElement).value).toBe('connect')
    Cookies.remove('csrftoken')
  })

  it('disconnects a connected provider and updates the list from the response', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { status: 200, data: [] }))
    render(
      <ConnectionsList
        initialProviders={[googleConnection]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    const [googleRow] = screen.getAllByRole('listitem')
    await confirming(
      within(googleRow).getByRole('button', { name: 'Disconnect' }),
      "Disconnect Google?You can't sign in with it until you connect it again."
    )

    expect(toast.success).toHaveBeenCalledWith('Account disconnected.')
    const [request] = vi.mocked(globalThis.fetch).mock.calls.at(-1) as unknown as [Request]
    expect(await request.json()).toEqual({ provider: 'google', account: 'uid-1' })
    expect(within(googleRow).getByText('Not connected')).toBeTruthy()
  })

  it('shows a toast error when disconnecting fails', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        errors: [{ code: 'cannot', message: 'Cannot disconnect your only login method.' }],
      })
    )
    render(
      <ConnectionsList
        initialProviders={[googleConnection]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    const [googleRow] = screen.getAllByRole('listitem')
    await confirming(within(googleRow).getByRole('button', { name: 'Disconnect' }))

    expect(toast.error).toHaveBeenCalledWith('Cannot disconnect your only login method.')
  })

  it('falls back to a generic error message when disconnecting fails with no errors array', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, { status: 400 }))
    render(
      <ConnectionsList
        initialProviders={[googleConnection]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    const [googleRow] = screen.getAllByRole('listitem')
    await confirming(within(googleRow).getByRole('button', { name: 'Disconnect' }))

    expect(toast.error).toHaveBeenCalledWith('Could not disconnect account.')
  })

  it('falls back to a generic error message when the errors array is empty', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, { status: 400, errors: [] }))
    render(
      <ConnectionsList
        initialProviders={[googleConnection]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    const [googleRow] = screen.getAllByRole('listitem')
    await confirming(within(googleRow).getByRole('button', { name: 'Disconnect' }))

    expect(toast.error).toHaveBeenCalledWith('Could not disconnect account.')
  })
})

describe('ConnectionsList connect-flow errors', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  it.each([
    ['cancelled', 'Connection canceled.'],
    ['connected_other', 'That account is already connected to a different user.'],
    ['permission_denied', 'Log in to connect an account.'],
    ['unknown', 'Could not connect that account. Try again.'],
  ])('shows an inline error for connectError=%s and clears it from the URL', (connectError, message) => {
    render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
        connectError={connectError}
      />
    )

    expect(screen.getByRole('alert').textContent).toBe(message)
    expect(screen.getByRole('alert').className).toContain('border-b border-border px-5 py-3')
    expect(replace).toHaveBeenCalledWith('/profile/connections')
  })

  it('sends somebody the gate turned back off to prove it is them, and back here, with no dead-end message', () => {
    render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
        connectError="reauthentication_required"
      />
    )

    // Which provider isn't known here, as in a tab that keeps nothing.
    expect(replace).toHaveBeenCalledExactlyOnceWith('/auth/prove?next=%2Fprofile%2Fconnections')
    expect(screen.queryByText(/./, { selector: 'p.text-destructive' })).toBeNull()
  })

  it('connects, and asks for a proof, in a browser that stores nothing', async () => {
    Cookies.set('csrftoken', 'abc123')
    const denied = vi.spyOn(window, 'sessionStorage', 'get')
    onTestFinished(() => denied.mockRestore())
    HTMLFormElement.prototype.submit = vi.fn()
    denied.mockImplementation(() => {
      throw new Error('denied')
    })
    render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
        connectError="reauthentication_required"
      />
    )
    expect(replace).toHaveBeenCalledExactlyOnceWith('/auth/prove?next=%2Fprofile%2Fconnections')

    await userEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Connect' }))
    expect(HTMLFormElement.prototype.submit).toHaveBeenCalledOnce()
    document.querySelectorAll('form').forEach((form) => form.remove())
    Cookies.remove('csrftoken')
  })

  it('goes on to the provider asked for, on the way back from proving it is them', async () => {
    HTMLFormElement.prototype.submit = vi.fn()
    Cookies.set('csrftoken', 'abc123')
    const list = (connectError?: string) => (
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
        connectError={connectError}
      />
    )
    window.history.replaceState(null, '', '/profile/connections?error=reauthentication_required')
    const { unmount } = render(list())
    await userEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: 'Connect' }))
    expect(sessionStorage.getItem('connecting-provider')).toBe('github')
    unmount()
    document.querySelectorAll('form').forEach((form) => form.remove())

    render(list('reauthentication_required')).unmount()
    const next = new URL(replace.mock.calls[0][0], 'http://x').searchParams.get('next')!
    expect(next).toMatch(/^\/profile\/connections\?resume=/)

    window.history.replaceState(null, '', next)
    render(list())
    await vi.waitFor(() => expect(document.querySelector('form')).toBeTruthy())
    const { elements } = document.querySelector('form') as HTMLFormElement
    expect((elements.namedItem('provider') as HTMLInputElement).value).toBe('github')
    expect((elements.namedItem('process') as HTMLInputElement).value).toBe('connect')
    Cookies.remove('csrftoken')
    sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  it('disconnects by itself, on the way back from proving it is them', async () => {
    returningFrom('connections:disconnect', { provider: 'google', account: 'uid-1' }, '/profile/connections')
    await afterProving(
      async (sent) => {
        render(
          <ConnectionsList
            initialProviders={[googleConnection]}
            connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
            callbackUrl="https://example.test/profile/connections"
          />
        )
        const request = await sent('DELETE', '/v0/browser/account/providers')
        expect(await request.json()).toEqual({ provider: 'google', account: 'uid-1' })
      },
      { status: 200, data: [] }
    )
  })

  it('keeps showing the error message even after the URL is cleared', () => {
    const { rerender } = render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
        connectError="cancelled"
      />
    )
    expect(screen.getByText('Connection canceled.')).toBeTruthy()

    // Simulates the re-render page.tsx triggers once router.replace() drops `error` from the URL.
    rerender(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )
    expect(screen.getByText('Connection canceled.')).toBeTruthy()
  })

  it('shows no error message and does not touch the URL when there is no connectError', () => {
    const { container } = render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    // No error paragraph at all, not even an empty one.
    expect(container.querySelector('.text-destructive')).toBeNull()
    expect(replace).not.toHaveBeenCalled()
  })

  it('re-runs the URL-clearing effect when a new connectError prop arrives after mount', () => {
    const { rerender } = render(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )
    expect(replace).not.toHaveBeenCalled()

    rerender(
      <ConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
        connectError="cancelled"
      />
    )

    expect(replace).toHaveBeenCalledWith('/profile/connections')
  })
})

describe('ConnectionsList with no providers configured', () => {
  it('shows an empty-state message instead of a list', async () => {
    vi.resetModules()
    vi.doMock('@/lib/socialProviders', () => ({ socialProviders: () => [] }))
    const { ConnectionsList: EmptyConnectionsList } = await import('@/components/app-auth/ConnectionsList')

    render(
      <EmptyConnectionsList
        initialProviders={[]}
        connectAction="https://auth.example.test/v0/browser/auth/provider/redirect"
        callbackUrl="https://example.test/profile/connections"
      />
    )

    expect(screen.getByText('No social providers are configured.')).toBeTruthy()
  })
})
