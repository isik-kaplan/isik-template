import DocumentVersionPage, { generateMetadata } from '@/app/docs/legal/[doc]/[version]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { LEGAL_DOCUMENTS: { ENABLED: true }, DOMAIN: 'example.test' } }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
const currentDocument = vi.fn()
const publishedDocumentVersion = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ currentDocument, publishedDocumentVersion }) }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'example.test', 'x-forwarded-proto': 'https' }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))

const API = 'https://api.example.test'
const read = (label: string, fields: object = {}) => ({
  data: {
    key: 'terms-of-service',
    label,
    requires_reacceptance: true,
    effective_at: null,
    published_at: '2026-03-01T12:00:00Z',
    language: 'en',
    markdown: `Version ${label} text.`,
    ...fields,
  },
})
const page = (version: string, doc = 'terms-of-service') =>
  DocumentVersionPage({ params: Promise.resolve({ doc, version }) })

describe('DocumentVersionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    currentDocument.mockResolvedValue(read('3'))
    publishedDocumentVersion.mockImplementation(async (_doc: string, label: string) => read(label))
  })

  it('shows the version in force at /latest, as the bare address does', async () => {
    render(await page('latest'))

    expect(currentDocument).toHaveBeenCalledExactlyOnceWith('terms-of-service', 'en')
    expect(publishedDocumentVersion).not.toHaveBeenCalled()
    expect(screen.getByText('Version 3 text.')).toBeTruthy()
    expect(screen.getByText('Version 3, in force since March 1, 2026.')).toBeTruthy()
    expect(screen.queryByText(/kept at this address/)).toBeNull()
  })

  it('shows an earlier version by its label, says it is not the one in force, and links to that one', async () => {
    render(await page('v1'))

    expect(publishedDocumentVersion).toHaveBeenCalledWith('terms-of-service', '1', 'en')
    expect(screen.getByText('Version 1 text.')).toBeTruthy()
    expect(screen.getByText('Version 1, in force from March 1, 2026.')).toBeTruthy()
    expect(screen.getByText(/kept at this address for good/).textContent).toBe(
      'This is an earlier or upcoming version, kept at this address for good. Read the version in force'
    )
    expect(screen.getByRole('link', { name: 'Read the version in force' }).getAttribute('href')).toBe(
      '/docs/legal/terms-of-service'
    )
    // Its downloads are its own.
    expect(screen.getByRole('link', { name: 'Markdown' }).getAttribute('href')).toBe(
      `${API}/v0/documents/terms-of-service/versions/1/download/?language=en&as=md`
    )
  })

  it('says nothing more about the version in force when the label asked for is that one', async () => {
    render(await page('v3'))

    expect(screen.getByText('Version 3 text.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Read the version in force' })).toBeNull()
  })

  it('points a reader of the only version on to the bare address while nothing is in force yet', async () => {
    currentDocument.mockResolvedValue({ data: undefined })
    publishedDocumentVersion.mockResolvedValue(read('1', { effective_at: '2026-09-01T00:00:00Z' }))

    render(await page('v1'))

    expect(screen.getByText('Version 1, in force from September 1, 2026.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Read the version in force' })).toBeTruthy()
  })

  it('shows a version labelled with dots, its links keeping the label', async () => {
    render(await page('v2.1.0-rc.1'))

    expect(publishedDocumentVersion).toHaveBeenCalledWith('terms-of-service', '2.1.0-rc.1', 'en')
    expect(screen.getByText('Version 2.1.0-rc.1, in force from March 1, 2026.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Link to this version' }).getAttribute('href')).toBe(
      '/docs/legal/terms-of-service/v2.1.0-rc.1'
    )
    expect(screen.getByRole('link', { name: 'Plain text' }).getAttribute('href')).toBe(
      `${API}/v0/documents/terms-of-service/versions/2.1.0-rc.1/download/?language=en&as=txt`
    )
  })

  it.each(['v9', 'v0', 'v2.1'])(
    'is a 404 for %j, which the API has no published version of, without the "not added yet" card',
    async (version) => {
      publishedDocumentVersion.mockResolvedValue({ data: undefined })

      await expect(page(version)).rejects.toThrow('NOT_FOUND')
      expect(publishedDocumentVersion).toHaveBeenCalledWith('terms-of-service', version.slice(1), 'en')
    }
  )

  it.each(['2', 'V2', 'v', `v${'1'.repeat(65)}`, 'current', '', 'av2'])(
    'is a 404 for %j, without asking the API',
    async (version) => {
      await expect(page(version)).rejects.toThrow('NOT_FOUND')
      expect(currentDocument).not.toHaveBeenCalled()
      expect(publishedDocumentVersion).not.toHaveBeenCalled()
    }
  )

  it('is a 404 for a slug the definition does not name', async () => {
    await expect(page('v1', 'unknown')).rejects.toThrow('NOT_FOUND')
    expect(publishedDocumentVersion).not.toHaveBeenCalled()
  })
})

describe('generateMetadata', () => {
  it("titles the page with the document's name, and adds nothing for a slug that will be a 404", async () => {
    expect(await generateMetadata({ params: Promise.resolve({ doc: 'privacy-policy', version: 'v1' }) })).toEqual({
      title: 'Privacy Policy',
    })
    expect(await generateMetadata({ params: Promise.resolve({ doc: 'unknown', version: 'v1' }) })).toStrictEqual({})
  })
})
