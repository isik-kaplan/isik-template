import { RetryStoreEventButton } from '@/components/app-admin/RetryStoreEventButton'

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const ok = () => ({ data: {}, error: undefined, response: new Response(null, { status: 200 }) })
const failed = () => ({ data: undefined, error: {}, response: new Response(null, { status: 500 }) })
const api = { retryStoreEvent: vi.fn(async (_id: string, _key: string) => ok()) }
vi.mock('@/lib/apiClients', () => ({ createApi: () => api }))

// The trigger opens the dialog, whose own button of the same name confirms.
const confirm = () => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Retry' }))

describe('RetryStoreEventButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks first, then retries the event under a key and reads the page again', async () => {
    render(<RetryStoreEventButton id="s1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Retry this event?' })).toBeTruthy()
    expect(
      screen.getByText('It is handled again now, with a fresh run of attempts, and may change what the person holds.')
    ).toBeTruthy()
    expect(api.retryStoreEvent).not.toHaveBeenCalled()
    await confirm()

    expect(api.retryStoreEvent).toHaveBeenCalledExactlyOnceWith('s1', expect.any(String))
    expect(toast.success).toHaveBeenCalledWith('Handed over to be tried again.')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('says so when that fails, and tries again under the same key until it is done', async () => {
    api.retryStoreEvent.mockResolvedValueOnce(failed() as never)
    render(<RetryStoreEventButton id="s1" />)
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await confirm()
    expect(toast.error).toHaveBeenCalledWith("Couldn't retry it - try again.")
    expect(refresh).not.toHaveBeenCalled()
    await confirm()
    // Done, its dialog closes: asked for once more, it is another attempt.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await confirm()

    const keys = api.retryStoreEvent.mock.calls.map(([, key]) => key)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[0])
  })
})
