import { RetryDeliveryButton } from '@/components/app-webhooks/RetryDeliveryButton'
import { UnparkEndpointButton } from '@/components/app-webhooks/UnparkEndpointButton'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const ok = () => ({ data: {}, error: undefined, response: new Response(null, { status: 200 }) })
const failed = () => ({ data: undefined, error: {}, response: new Response(null, { status: 500 }) })
const api = {
  unparkStaffWebhookEndpoint: vi.fn(async () => ok()),
  retryStaffWebhookDelivery: vi.fn(async () => ok()),
}
vi.mock('@/lib/apiClients', () => ({ createApi: () => api }))

// The trigger opens the dialog, whose own button of the same name confirms.
async function confirm(name: string) {
  await userEvent.click(screen.getByRole('button', { name }))
  await userEvent.click(screen.getAllByRole('button', { name }).at(-1)!)
}

describe('UnparkEndpointButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks first, then unparks the endpoint under a key and reads the page again', async () => {
    render(<UnparkEndpointButton id="e1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Unpark' }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Unpark this endpoint?' })).toBeTruthy()
    expect(screen.getByText('Deliveries are sent to it again, its failures forgotten.')).toBeTruthy()
    await userEvent.click(screen.getAllByRole('button', { name: 'Unpark' }).at(-1)!)

    expect(api.unparkStaffWebhookEndpoint).toHaveBeenCalledWith('e1', expect.any(String))
    expect(toast.success).toHaveBeenCalledWith('Unparked.')
    expect(refresh).toHaveBeenCalled()
  })

  it('says so in its own words when that fails', async () => {
    api.unparkStaffWebhookEndpoint.mockResolvedValueOnce(failed() as never)
    render(<UnparkEndpointButton id="e1" />)

    await confirm('Unpark')

    expect(toast.error).toHaveBeenCalledWith("Couldn't unpark it - try again.")
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('RetryDeliveryButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks first, then sends the delivery again under a key and reads the page again', async () => {
    render(<RetryDeliveryButton id="d1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Send this delivery again?' })).toBeTruthy()
    expect(screen.getByText('It goes out again now, with a fresh run of attempts.')).toBeTruthy()
    await userEvent.click(screen.getAllByRole('button', { name: 'Retry' }).at(-1)!)

    expect(api.retryStaffWebhookDelivery).toHaveBeenCalledWith('d1', expect.any(String))
    expect(toast.success).toHaveBeenCalledWith('Sent again.')
    expect(refresh).toHaveBeenCalled()
  })

  it('says so in its own words when that fails', async () => {
    api.retryStaffWebhookDelivery.mockResolvedValueOnce(failed() as never)
    render(<RetryDeliveryButton id="d1" />)

    await confirm('Retry')

    expect(toast.error).toHaveBeenCalledWith("Couldn't send it again - try again.")
    expect(refresh).not.toHaveBeenCalled()
  })
})
