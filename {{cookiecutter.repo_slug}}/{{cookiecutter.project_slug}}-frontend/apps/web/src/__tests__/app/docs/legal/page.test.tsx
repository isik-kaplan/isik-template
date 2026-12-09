import LegalIndexPage from '@/app/docs/legal/page'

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
  it('sends a bare /docs/legal to the first document', () => {
    expect(() => LegalIndexPage()).toThrow('REDIRECT:/docs/legal/terms-of-service')
  })

  it('is not found when the bake chose no documents', async () => {
    vi.resetModules()
    vi.doMock('@/legal/documents.json', () => ({ default: { documents: [] } }))
    const { default: Page } = await import('@/app/docs/legal/page')

    expect(() => Page()).toThrow('NOT_FOUND')
    vi.doUnmock('@/legal/documents.json')
  })
})
