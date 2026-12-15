import { BrowserPushPanel } from '@/components/app-auth/BrowserPushPanel'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const browserPushState = vi.fn()
const turnOnBrowserPush = vi.fn()
const turnOffBrowserPush = vi.fn()
vi.mock('@/lib/browserPush', () => ({
  browserPushState: () => browserPushState(),
  turnOnBrowserPush: (key: string) => turnOnBrowserPush(key),
  turnOffBrowserPush: () => turnOffBrowserPush(),
}))
const toastError = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (message: string) => toastError(message) } }))

describe('BrowserPushPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    browserPushState.mockResolvedValue('off')
  })

  it('shows nothing while web push is off', async () => {
    const { container } = render(<BrowserPushPanel pushKey={null} />)

    await vi.waitFor(() => expect(browserPushState).toHaveBeenCalled())
    expect(container.textContent).toBe('')
  })

  it('shows nothing where the browser has no push', async () => {
    browserPushState.mockResolvedValue('unsupported')
    const { container } = render(<BrowserPushPanel pushKey="BKey" />)

    await vi.waitFor(() => expect(browserPushState).toHaveBeenCalled())
    expect(container.textContent).toBe('')
  })

  it('turns this browser on with the key, then offers to turn it off', async () => {
    turnOnBrowserPush.mockResolvedValue('on')
    render(<BrowserPushPanel pushKey="BKey" />)

    expect(await screen.findByText('Get your notifications here, even with this site closed.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'This browser' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }))

    expect(turnOnBrowserPush).toHaveBeenCalledWith('BKey')
    expect((await screen.findByRole('button', { name: 'Turn off' })).hasAttribute('disabled')).toBe(false)
  })

  it('turns this browser off', async () => {
    browserPushState.mockResolvedValue('on')
    render(<BrowserPushPanel pushKey="BKey" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Turn off' }))

    expect(turnOffBrowserPush).toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: 'Turn on' }))
    expect(turnOnBrowserPush).toHaveBeenCalledWith('BKey')
  })

  it('says where to allow it once the browser blocks it, with nothing to press', async () => {
    browserPushState.mockResolvedValue('blocked')
    render(<BrowserPushPanel pushKey="BKey" />)

    expect(await screen.findByText(/blocks notifications from this site/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('says so when it could not change, and lets them try again', async () => {
    turnOnBrowserPush.mockRejectedValue(new TypeError('offline'))
    render(<BrowserPushPanel pushKey="BKey" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Turn on' }))

    expect(toastError).toHaveBeenCalledWith("Couldn't change that. Try again.")
    expect(screen.getByRole('button', { name: 'Turn on' }).hasAttribute('disabled')).toBe(false)
  })

  it('holds the button while it works', async () => {
    let finish: (state: string) => void = () => {}
    turnOnBrowserPush.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<BrowserPushPanel pushKey="BKey" />)

    await userEvent.click(await screen.findByRole('button', { name: 'Turn on' }))

    expect(screen.getByRole('button', { name: 'Turn on' }).hasAttribute('disabled')).toBe(true)
    finish('on')
    expect(await screen.findByRole('button', { name: 'Turn off' })).toBeTruthy()
  })
})
