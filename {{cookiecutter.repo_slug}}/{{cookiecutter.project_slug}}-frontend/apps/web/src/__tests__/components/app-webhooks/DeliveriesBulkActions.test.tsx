import { DeliveriesBulkActions } from '@/components/app-webhooks/DeliveriesBulkActions'

import { answering, confirm, picked, sentTo } from '@/__tests__/support/bulk'

import { waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const originalFetch = globalThis.fetch

describe('sending deliveries again in bulk', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('sends each picked delivery again', async () => {
    const fetchMock = answering(200, '{}')
    picked(<DeliveriesBulkActions />)

    await confirm('Retry')

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Deliveries sent again.'))
    expect(sentTo(fetchMock).sort()).toEqual([
      'POST /v0/staff-webhook-deliveries/a/retry/',
      'POST /v0/staff-webhook-deliveries/b/retry/',
    ])
    expect(refresh).toHaveBeenCalled()
  })

  it("says some weren't sent when the endpoint is parked", async () => {
    answering(409, '{}')
    picked(<DeliveriesBulkActions />)

    await confirm('Retry')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Some deliveries weren't sent again - try again."))
  })
})
