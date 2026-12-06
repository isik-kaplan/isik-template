import DocumentsPage from '@/app/admin/documents/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app/PageShell', async () => ({ PageShell: (await import('../shell')).TestPageShell }))
vi.mock('@/components/app-admin/NewDraftButton', () => ({
  NewDraftButton: ({ document, fromVersion }: { document: string; fromVersion: number | null }) => (
    <p>
      new draft of {document} from {String(fromVersion)}
    </p>
  ),
}))
const me = vi.fn()
const legalDocumentVersions = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, legalDocumentVersions }) }))

const WRITER = { data: { is_staff: true, is_superuser: false, permissions: ['legal:manage:document'] } }
const version = (number: number, status: string, languages: string[]) => ({
  id: `v${number}`,
  number,
  status,
  texts: languages.map((language) => ({ id: `${number}-${language}`, language })),
})

describe('DocumentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(WRITER)
    legalDocumentVersions.mockImplementation(async (document: string) => ({
      data: {
        results:
          document === 'terms-of-service' ? [version(2, 'draft', []), version(1, 'published', ['en', 'tr'])] : [],
      },
    }))
  })

  it('lists each document with its versions, and starts a draft from the one published', async () => {
    render(await DocumentsPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Legal documents')
    expect(screen.getByTestId('description').textContent).toBe(
      "What signing up agrees to. Each version is a draft until it's published, and can't change after."
    )
    expect(screen.getAllByText('Draft')[0].className).toContain('border-border')
    expect(screen.getAllByText('Published')[0].className).toContain('bg-secondary')
    const terms = screen.getByRole('region', { name: 'Terms of Service' })
    expect(within(terms).getByText('new draft of terms-of-service from 1')).toBeTruthy()
    expect(
      within(terms)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Version 2DraftNo text yet', 'Version 1PublishedLanguages: en, tr'])
    expect(within(terms).getByRole('link', { name: 'Version 2' }).getAttribute('href')).toBe('/documents/v2')
    const privacy = screen.getByRole('region', { name: 'Privacy Policy' })
    expect(within(privacy).getByText('No versions yet.')).toBeTruthy()
    expect(within(privacy).getByText('new draft of privacy-policy from null')).toBeTruthy()
  })

  it('shows staff without the permission the versions, and no way to start one', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await DocumentsPage())

    expect(screen.queryByText(/new draft of/)).toBeNull()
    expect(screen.getAllByRole('region')).toHaveLength(2)
  })

  it('reads a document whose versions could not be read as having none', async () => {
    legalDocumentVersions.mockResolvedValue({ data: undefined })

    render(await DocumentsPage())

    expect(screen.getAllByText('No versions yet.')).toHaveLength(2)
  })

  it('is not found for somebody who may not see it, or when signed out', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(DocumentsPage()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(DocumentsPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('is not found when the bake chose no documents', async () => {
    vi.resetModules()
    vi.doMock('@/legal/documents.json', () => ({ default: { documents: [] } }))
    const { default: Page } = await import('@/app/admin/documents/page')

    await expect(Page()).rejects.toThrow('NEXT_NOT_FOUND')
    vi.doUnmock('@/legal/documents.json')
  })
})
