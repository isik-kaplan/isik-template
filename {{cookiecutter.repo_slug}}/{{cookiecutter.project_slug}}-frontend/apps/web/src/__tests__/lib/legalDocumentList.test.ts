import { LEGAL_DOCUMENTS } from '@/__tests__/support/legalDocumentList'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('@/lib/legalDocumentList')

const CONFIG = vi.hoisted(() => ({ LEGAL_DOCUMENTS: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))
const answer = vi.hoisted(() => ({ data: undefined as unknown, language: undefined as string | undefined }))
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({
    legalDocuments: async (language: string) => {
      answer.language = language
      return { data: answer.data }
    },
  }),
}))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'tr' }))

// React's cache keeps one answer per request; outside one, each call asks again, which these tests rely on.
const { legalDocument, legalDocuments } = await import('@/lib/legalDocumentList')

describe('legalDocuments', () => {
  beforeEach(() => {
    answer.data = LEGAL_DOCUMENTS
    answer.language = undefined
  })
  afterEach(() => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
  })

  it("is the backend's list, asked for in the visitor's language", async () => {
    expect(await legalDocuments()).toEqual(LEGAL_DOCUMENTS)
    expect(answer.language).toBe('tr')
  })

  it('is none while LEGAL_DOCUMENTS__ENABLED is off, without asking', async () => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = false
    expect(await legalDocuments()).toEqual([])
    expect(answer.language).toBeUndefined()
  })

  it('is none when the backend gives no answer', async () => {
    answer.data = undefined
    expect(await legalDocuments()).toEqual([])
  })
})

describe('legalDocument', () => {
  beforeEach(() => {
    answer.data = LEGAL_DOCUMENTS
  })

  it('finds a declared document by its slug, and nothing for any other', async () => {
    expect(await legalDocument('privacy-policy')).toEqual(LEGAL_DOCUMENTS[1])
    expect(await legalDocument('no-such-document')).toBeUndefined()
  })
})
