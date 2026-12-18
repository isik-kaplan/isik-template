import LegalIndexPage from '@/app/docs/legal/page'
import { legalDocuments } from '@/lib/legalDocumentList'

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { LEGAL_DOCUMENTS: { ENABLED: true } } }))

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`)
  },
}))

describe('LegalIndexPage', () => {
  it('sends a bare /docs/legal to the first document', async () => {
    await expect(LegalIndexPage()).rejects.toThrow('REDIRECT:/docs/legal/terms-of-service')
  })

  it('is not found when no document is declared', async () => {
    vi.mocked(legalDocuments).mockResolvedValueOnce([])
    await expect(LegalIndexPage()).rejects.toThrow('NOT_FOUND')
  })
})
