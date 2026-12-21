import { AttachmentsBulkActions } from '@/components/app-admin/AttachmentsBulkActions'

import { answering, confirm, picked, sentTo } from '@/__tests__/support/bulk'

import { waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const originalFetch = globalThis.fetch

describe('deleting unused files in bulk', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('deletes each picked file over whatever version it is at', async () => {
    const fetchMock = answering(204, null)
    picked(<AttachmentsBulkActions />)

    await confirm('Delete')

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Files deleted.'))
    expect(sentTo(fetchMock).sort()).toEqual(['DELETE /v0/attachments/a/', 'DELETE /v0/attachments/b/'])
    expect((fetchMock.mock.calls[0][0] as Request).headers.get('If-Match')).toBe('*')
    expect(refresh).toHaveBeenCalled()
  })

  it("says some weren't deleted when one is refused", async () => {
    answering(409, '{}')
    picked(<AttachmentsBulkActions />)

    await confirm('Delete')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Some files weren't deleted - try again."))
  })
})
