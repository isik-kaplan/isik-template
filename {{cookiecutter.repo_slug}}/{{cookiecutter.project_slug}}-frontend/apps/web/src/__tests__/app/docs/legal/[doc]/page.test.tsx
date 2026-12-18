import { LEGAL_DOCUMENTS } from '@/__tests__/support/legalDocumentList'
import DocumentPage, { generateMetadata } from '@/app/docs/legal/[doc]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ LEGAL_DOCUMENTS: { ENABLED: true }, DOMAIN: 'example.test' }))
vi.mock('@/config/public', () => ({ CONFIG }))
const getLanguage = vi.fn()
vi.mock('@/lib/getSession', () => ({ getLanguage: () => getLanguage() }))
const currentDocument = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ currentDocument }) }))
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
    label: '3',
    requires_reacceptance: true,
    effective_at: null,
    published_at: '2026-03-01T12:00:00Z',
    language: 'en',
    markdown: '# Heading\n\nBody *text*.',
    ...fields,
  },
})

const pageFor = async (doc: string) => render(await DocumentPage({ params: Promise.resolve({ doc }) }))

describe('DocumentPage', () => {
  beforeEach(() => {
    getLanguage.mockResolvedValue('en')
    currentDocument.mockReset()
  })

  it.each(LEGAL_DOCUMENTS.map(({ key }) => key))(
    'renders the version of %s in force, under its title',
    async (slug) => {
      currentDocument.mockResolvedValue(current({ key: slug }))

      await pageFor(slug)

      expect(currentDocument).toHaveBeenCalledWith(slug, 'en')
      expect(screen.getByRole('heading', { level: 1, name: TITLES[slug as keyof typeof TITLES] })).toBeTruthy()
      expect(screen.getByRole('heading', { name: 'Heading' })).toBeTruthy()
      expect(screen.getByText('text').tagName).toBe('EM')
      expect(screen.getByRole('article').getAttribute('lang')).toBe('en')
      expect(screen.queryByText("This document hasn't been added yet")).toBeNull()
      expect(screen.queryByText(/isn't available in your language/)).toBeNull()
    }
  )

  it('says which version it is and since when, from its date or else from when it was published', async () => {
    currentDocument.mockResolvedValue(current())
    const { unmount } = await pageFor('terms-of-service')
    expect(screen.getByText('Version 3, in force since March 1, 2026.')).toBeTruthy()
    unmount()

    currentDocument.mockResolvedValue(current({ effective_at: '2026-04-02T12:00:00Z' }))
    await pageFor('terms-of-service')
    expect(screen.getByText('Version 3, in force since April 2, 2026.')).toBeTruthy()
  })

  it('lists what is on the page beside the text, and links to this version for good', async () => {
    currentDocument.mockResolvedValue(
      current({ markdown: '# Terms\n\n## 1\\. Your account\n\ntext\n\n### Your data\n\n## 2\\. Ending' })
    )

    await pageFor('terms-of-service')

    const contents = screen.getByRole('navigation', { name: 'On this page' })
    expect(
      Array.from(contents.querySelectorAll('li')).map((item) => [
        item.textContent,
        item.querySelector('a')!.getAttribute('href'),
        item.className,
      ])
    ).toEqual([
      ['1. Your account', '#1-your-account', 'pl-3'],
      ['Your data', '#your-data', 'pl-6'],
      ['2. Ending', '#2-ending', 'pl-3'],
    ])
    // Each entry lands on its heading.
    expect(screen.getByRole('heading', { name: '1. Your account' }).id).toBe('1-your-account')
    const version = screen.getByRole('region', { name: 'This version' })
    expect(version.textContent).toContain('Version 3, in force since March 1, 2026.')
    expect(screen.getByRole('link', { name: 'Link to this version' }).getAttribute('href')).toBe(
      '/docs/legal/terms-of-service/v3'
    )
  })

  it('lists no contents for a text without headings', async () => {
    currentDocument.mockResolvedValue(current({ markdown: 'Just a paragraph.' }))

    await pageFor('terms-of-service')

    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull()
  })

  it('offers the version as Markdown and as plain text, in the language shown', async () => {
    currentDocument.mockResolvedValue(current())

    await pageFor('terms-of-service')

    const downloads = screen.getByRole('navigation', { name: 'Download this version' })
    expect(
      Array.from(downloads.querySelectorAll('a')).map((link) => [link.textContent, link.getAttribute('href')])
    ).toEqual([
      ['Markdown', `${API}/v0/documents/terms-of-service/versions/3/download/?language=en&as=md`],
      ['Plain text', `${API}/v0/documents/terms-of-service/versions/3/download/?language=en&as=txt`],
    ])
  })

  it("shows an attachment's image from the API, and leaves other links as they are", async () => {
    currentDocument.mockResolvedValue(
      current({ markdown: '![logo](attachment:abc)\n\n[home](https://example.test/) [bad](javascript:alert(1))' })
    )

    await pageFor('terms-of-service')

    expect(screen.getByRole('img', { name: 'logo' }).getAttribute('src')).toBe(`${API}/v0/attachments/abc/file/`)
    expect(screen.getByRole('link', { name: 'home' }).getAttribute('href')).toBe('https://example.test/')
    expect(screen.getByText('bad').getAttribute('href')).toBe('')
  })

  it('says a document has not been added yet, rather than failing, while nothing is published', async () => {
    currentDocument.mockResolvedValue({ data: undefined })

    await pageFor('terms-of-service')

    expect(screen.getByText("This document hasn't been added yet")).toBeTruthy()
    expect(screen.getByText('Its text will appear here once it has been published.')).toBeTruthy()
    expect(screen.queryByRole('article')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Download this version' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeTruthy()
  })

  it("says so, and marks the text's own language, when it falls back to another", async () => {
    getLanguage.mockResolvedValue('xx')
    currentDocument.mockResolvedValue(current())

    await pageFor('privacy-policy')

    expect(currentDocument).toHaveBeenCalledWith('privacy-policy', 'xx')
    expect(screen.getByText(/isn't available in your language yet/)).toBeTruthy()
    expect(screen.getByRole('article').getAttribute('lang')).toBe('en')
  })

  it('is a 404 for every document while they are switched off, without asking the API', async () => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = false

    await expect(DocumentPage({ params: Promise.resolve({ doc: 'terms-of-service' }) })).rejects.toThrow('NOT_FOUND')
    expect(currentDocument).not.toHaveBeenCalled()
    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
  })

  it('is a 404 for a slug no document is declared under, without asking the API', async () => {
    for (const doc of ['unknown', 'constructor', '..%2Fsecrets', 'terms-of-service.md']) {
      await expect(DocumentPage({ params: Promise.resolve({ doc }) })).rejects.toThrow('NOT_FOUND')
    }
    expect(currentDocument).not.toHaveBeenCalled()
  })

  it('adds the cookies and storage disclosure to the document that carries it, and only there', async () => {
    currentDocument.mockResolvedValue({ data: undefined })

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
