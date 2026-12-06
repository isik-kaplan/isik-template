import LegalDocumentPage, { generateMetadata } from '@/app/legal/[doc]/page'
import { LEGAL_DOCUMENTS } from '@/lib/legalDocuments'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test' } }))
const getLanguage = vi.fn()
vi.mock('@/lib/getSession', () => ({ getLanguage: () => getLanguage() }))
const currentLegalDocument = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ currentLegalDocument }) }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'example.test', 'x-forwarded-proto': 'https' }),
}))
// notFound() interrupts rendering in real Next.js; thrown here too, so nothing after it can run.
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))

const TITLES = { 'terms-of-service': 'Terms of Service', 'privacy-policy': 'Privacy Policy' } as const
const API = 'https://api.example.test'

const current = (fields: object = {}) => ({
  data: {
    key: 'terms-of-service',
    number: 3,
    effective_at: null,
    published_at: '2026-03-01T12:00:00Z',
    language: 'en',
    markdown: '# Heading\n\nBody *text*.',
    ...fields,
  },
})

const pageFor = async (doc: string) => render(await LegalDocumentPage({ params: Promise.resolve({ doc }) }))

describe('LegalDocumentPage', () => {
  beforeEach(() => {
    getLanguage.mockResolvedValue('en')
    currentLegalDocument.mockReset()
  })

  it.each(LEGAL_DOCUMENTS.map(({ slug }) => slug))(
    'renders the version of %s in force, under its title',
    async (slug) => {
      currentLegalDocument.mockResolvedValue(current({ key: slug }))

      await pageFor(slug)

      expect(currentLegalDocument).toHaveBeenCalledWith(slug, 'en')
      expect(screen.getByRole('heading', { level: 1, name: TITLES[slug] })).toBeTruthy()
      expect(screen.getByRole('heading', { name: 'Heading' })).toBeTruthy()
      expect(screen.getByText('text').tagName).toBe('EM')
      expect(screen.getByRole('article').getAttribute('lang')).toBe('en')
      expect(screen.queryByText("This document hasn't been added yet")).toBeNull()
      expect(screen.queryByText(/isn't available in your language/)).toBeNull()
    }
  )

  it('says which version it is and since when, from its date or else from when it was published', async () => {
    currentLegalDocument.mockResolvedValue(current())
    const { unmount } = await pageFor('terms-of-service')
    expect(screen.getByText('Version 3, in force since March 1, 2026.')).toBeTruthy()
    unmount()

    currentLegalDocument.mockResolvedValue(current({ effective_at: '2026-04-02T12:00:00Z' }))
    await pageFor('terms-of-service')
    expect(screen.getByText('Version 3, in force since April 2, 2026.')).toBeTruthy()
  })

  it('offers the version as Markdown and as plain text, in the language shown', async () => {
    currentLegalDocument.mockResolvedValue(current())

    await pageFor('terms-of-service')

    const downloads = screen.getByRole('navigation', { name: 'Download this version' })
    expect(
      Array.from(downloads.querySelectorAll('a')).map((link) => [link.textContent, link.getAttribute('href')])
    ).toEqual([
      ['Markdown', `${API}/v0/legal-documents/terms-of-service/versions/3/download/?language=en&as=md`],
      ['Plain text', `${API}/v0/legal-documents/terms-of-service/versions/3/download/?language=en&as=txt`],
    ])
  })

  it("shows an attachment's image from the API, and leaves other links as they are", async () => {
    currentLegalDocument.mockResolvedValue(
      current({ markdown: '![logo](attachment:abc)\n\n[home](https://example.test/) [bad](javascript:alert(1))' })
    )

    await pageFor('terms-of-service')

    expect(screen.getByRole('img', { name: 'logo' }).getAttribute('src')).toBe(`${API}/v0/attachments/abc/`)
    expect(screen.getByRole('link', { name: 'home' }).getAttribute('href')).toBe('https://example.test/')
    expect(screen.getByText('bad').getAttribute('href')).toBe('')
  })

  it('says a document has not been added yet, rather than failing, while nothing is published', async () => {
    currentLegalDocument.mockResolvedValue({ data: undefined })

    await pageFor('terms-of-service')

    expect(screen.getByText("This document hasn't been added yet")).toBeTruthy()
    expect(screen.getByText('Its text will appear here once it has been published.')).toBeTruthy()
    expect(screen.queryByRole('article')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Download this version' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeTruthy()
  })

  it("says so, and marks the text's own language, when it falls back to another", async () => {
    getLanguage.mockResolvedValue('xx')
    currentLegalDocument.mockResolvedValue(current())

    await pageFor('privacy-policy')

    expect(currentLegalDocument).toHaveBeenCalledWith('privacy-policy', 'xx')
    expect(screen.getByText(/isn't available in your language yet/)).toBeTruthy()
    expect(screen.getByRole('article').getAttribute('lang')).toBe('en')
  })

  it('is a 404 for a slug the definition does not name, without asking the API', async () => {
    for (const doc of ['unknown', 'constructor', '..%2Fsecrets', 'terms-of-service.md']) {
      await expect(LegalDocumentPage({ params: Promise.resolve({ doc }) })).rejects.toThrow('NOT_FOUND')
    }
    expect(currentLegalDocument).not.toHaveBeenCalled()
  })

  it('adds the cookies and storage disclosure to the document that carries it, and only there', async () => {
    currentLegalDocument.mockResolvedValue({ data: undefined })

    const { unmount } = await pageFor('privacy-policy')
    expect(screen.getByRole('heading', { name: 'Cookies and storage' })).toBeTruthy()
    unmount()

    await pageFor('terms-of-service')
    expect(screen.queryByRole('heading', { name: 'Cookies and storage' })).toBeNull()
  })
})

describe('generateMetadata', () => {
  it("titles the page with the document's name", async () => {
    expect(await generateMetadata({ params: Promise.resolve({ doc: 'privacy-policy' }) })).toEqual({
      title: 'Privacy Policy',
    })
  })

  it('adds nothing for a slug that will be a 404', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ doc: 'unknown' }) })).toStrictEqual({})
  })
})
