import definition from '@/legal/documents.json'
import { LEGAL_DOCUMENTS, isLegalSlug, legalHref, legalTitles } from '@/lib/legalDocuments'

import { echoKeys } from '../support/translate'
import fc from 'fast-check'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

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
  it('is the page under /legal', () => {
    expect(legalHref('privacy-policy')).toBe('/legal/privacy-policy')
  })

  it('is wherever the bake was told a document lives', async () => {
    vi.resetModules()
    vi.doMock('@/legal/documents.json', () => ({
      default: { documents: [{ slug: 'terms-of-service', path: '/terms/current' }] },
    }))
    const { legalHref: href } = await import('@/lib/legalDocuments')

    expect(href('terms-of-service')).toBe('/terms/current')
    vi.doUnmock('@/legal/documents.json')
  })
})

// The tests above read a fixed definition; this reads the one the bake wrote.
describe('the baked documents.json', () => {
  it('names only titled documents, each at a path of its own', () => {
    const baked: { documents: { slug: string; path: string }[] } = JSON.parse(
      readFileSync(join(process.cwd(), 'src/legal/documents.json'), 'utf8')
    )
    const paths = baked.documents.map(({ path }) => path)

    for (const { slug, path } of baked.documents) {
      expect(isLegalSlug(slug) || slug in legalTitles(echoKeys)).toBe(true)
      expect(path).toMatch(/^(\/[a-z0-9]+(-[a-z0-9]+)*)+$/)
    }
    expect(new Set(paths).size).toBe(paths.length)
  })
})
