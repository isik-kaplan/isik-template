import { legalDocumentsAreOn, legalHref } from '@/lib/legalDocuments'

import { afterEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ LEGAL_DOCUMENTS: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))

describe('legalHref', () => {
  it('is the page under /docs/legal', () => {
    expect(legalHref('privacy-policy')).toBe('/docs/legal/privacy-policy')
  })
})

describe('legalDocumentsAreOn', () => {
  afterEach(() => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
  })

  it('follows LEGAL_DOCUMENTS__ENABLED, read at each call', () => {
    expect(legalDocumentsAreOn()).toBe(true)
    CONFIG.LEGAL_DOCUMENTS.ENABLED = false
    expect(legalDocumentsAreOn()).toBe(false)
  })
})
