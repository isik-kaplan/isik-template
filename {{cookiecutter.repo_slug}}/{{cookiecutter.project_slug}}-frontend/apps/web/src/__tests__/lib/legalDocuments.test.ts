import definition from '@/legal/documents.json'
import {
  LEGAL_DOCUMENTS,
  isLegalSlug,
  legalDocuments,
  legalDocumentsAreOn,
  legalHref,
  legalTitles,
} from '@/lib/legalDocuments'

import { echoKeys } from '../support/translate'
import fc from 'fast-check'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ LEGAL_DOCUMENTS: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))

describe('legalTitles', () => {
  it('titles exactly the documents the definition names, so neither can gain one the other lacks', () => {
    expect(Object.keys(legalTitles(echoKeys)).sort()).toEqual(definition.documents.map(({ slug }) => slug).sort())
  })

  it('reaches for each title by its own key', () => {
    expect(legalTitles(echoKeys)).toEqual({
      'terms-of-service': 'legal:termsOfServiceTitle',
      'privacy-policy': 'legal:privacyPolicyTitle',
    })
  })
})

describe('LEGAL_DOCUMENTS', () => {
  it('is the definition, in its order', () => {
    expect(LEGAL_DOCUMENTS).toEqual(definition.documents)
  })

  it('has exactly one document carrying the cookies and storage disclosure', () => {
    expect(LEGAL_DOCUMENTS.filter((document) => document.disclosesStorage)).toHaveLength(1)
  })
})

describe('isLegalSlug', () => {
  it('accepts every defined slug', () => {
    for (const { slug } of LEGAL_DOCUMENTS) expect(isLegalSlug(slug)).toBe(true)
  })

  it('refuses anything else, including names an object already has', () => {
    for (const value of ['', 'constructor', '__proto__', 'toString', '../terms-of-service', 'terms-of-service.md']) {
      expect(isLegalSlug(value)).toBe(false)
    }
    fc.assert(
      fc.property(fc.string(), (value) => isLegalSlug(value) === LEGAL_DOCUMENTS.some(({ slug }) => slug === value))
    )
  })
})

describe('legalHref', () => {
  it('is the page under /docs/legal', () => {
    expect(legalHref('privacy-policy')).toBe('/docs/legal/privacy-policy')
  })
})

// The tests above read a fixed definition; this reads the one the bake wrote.
describe('the baked documents.json', () => {
  it('names only titled documents, each once', () => {
    const baked: { documents: { slug: string }[] } = JSON.parse(
      readFileSync(join(process.cwd(), 'src/legal/documents.json'), 'utf8')
    )
    const slugs = baked.documents.map(({ slug }) => slug)

    for (const slug of slugs) expect(slug in legalTitles(echoKeys)).toBe(true)
    expect(new Set(slugs).size).toBe(slugs.length)
  })
})

describe('legalDocuments', () => {
  afterEach(() => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
  })

  it('is every document chosen while they are on, and none while LEGAL_DOCUMENTS__ENABLED is off', () => {
    expect(legalDocumentsAreOn()).toBe(true)
    expect(legalDocuments()).toBe(LEGAL_DOCUMENTS)

    CONFIG.LEGAL_DOCUMENTS.ENABLED = false

    expect(legalDocumentsAreOn()).toBe(false)
    expect(legalDocuments()).toEqual([])
    // What was chosen stays: it names an acceptance recorded while they were on.
    expect(LEGAL_DOCUMENTS).toEqual(definition.documents)
  })
})
