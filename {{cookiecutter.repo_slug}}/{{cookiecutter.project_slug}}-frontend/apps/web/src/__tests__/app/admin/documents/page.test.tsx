import { looks } from '@/__tests__/support/looks'
import DocumentsPage from '@/app/admin/documents/page'
import { legalDocuments } from '@/lib/legalDocumentList'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { LEGAL_DOCUMENTS: { ENABLED: true } } }))

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/NewDraftButton', () => ({
  NewDraftButton: ({
    document,
    fromVersion,
    nextLabel,
  }: {
    document: string
    fromVersion: string | null
    nextLabel: string | null
  }) => (
    <p>
      new draft of {document} from {String(fromVersion)} as {String(nextLabel)}
    </p>
  ),
}))
const me = vi.fn()
const documentVersions = vi.fn()
const nextDocumentLabel = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, documentVersions, nextDocumentLabel }) }))

const WRITER = { data: { is_staff: true, is_superuser: false, permissions: ['documents:manage:legal'] } }
const version = (label: string, status: string, languages: string[], requires_reacceptance = true) => ({
  id: `v${label}`,
  label,
  requires_reacceptance,
  status,
  texts: languages.map((language) => ({ id: `${label}-${language}`, language })),
})

describe('DocumentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(WRITER)
    documentVersions.mockImplementation(async (document: string) => ({
      data: {
        results:
          document === 'terms-of-service'
            ? [version('2', 'draft', [], false), version('1', 'published', ['en', 'tr'])]
            : [],
      },
    }))
    nextDocumentLabel.mockImplementation(async (document: string) => ({
      data: { document, next_label: document === 'terms-of-service' ? '3' : null },
    }))
  })

  it('lists each document with its versions, and starts a draft from the one published', async () => {
    render(await DocumentsPage())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Version |  |  | font-medium hover:underline",
        "Status |  |  | text-xs font-medium whitespace-nowrap text-foreground",
        "Languages |  |  | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Legal documents')
    expect(screen.getByTestId('description').textContent).toBe(
      "What signing up agrees to. Each version is a draft until it's published, and can't change after."
    )
    expect(screen.getAllByText('Draft')[0].className).toContain('border-border')
    expect(screen.getAllByText('Published')[0].className).toContain('bg-secondary')
    const terms = screen.getByRole('region', { name: 'Terms of Service' })
    expect(within(terms).getByText('new draft of terms-of-service from 1 as 3')).toBeTruthy()
    expect(
      within(terms)
        .getAllByRole('row')
        .map((row) => row.textContent)
    ).toEqual(['VersionStatusLanguages', 'Version 2DraftNo text yet', 'Version 1PublishedAgree againEnglish, Türkçe'])
    expect(within(terms).getByRole('link', { name: 'Version 2' }).getAttribute('href')).toBe('/documents/v2')
    const privacy = screen.getByRole('region', { name: 'Privacy Policy' })
    expect(within(privacy).getByText('No versions yet.')).toBeTruthy()
    expect(within(privacy).getByText('new draft of privacy-policy from null as null')).toBeTruthy()
  })

  it('shows staff without the permission the versions, and no way to start one', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await DocumentsPage())

    expect(screen.queryByText(/new draft of/)).toBeNull()
    expect(screen.getAllByRole('region')).toHaveLength(2)
  })

  it('reads a document whose versions could not be read as having none, and its next label as typed in', async () => {
    documentVersions.mockResolvedValue({ data: undefined })
    nextDocumentLabel.mockResolvedValue({ data: undefined })

    render(await DocumentsPage())

    expect(screen.getAllByText('No versions yet.')).toHaveLength(2)
    expect(screen.getByText('new draft of terms-of-service from null as null')).toBeTruthy()
  })

  it('is not found for somebody who may not see it, or when signed out', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(DocumentsPage()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(DocumentsPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('is not found when no document is declared', async () => {
    vi.mocked(legalDocuments).mockResolvedValueOnce([])
    await expect(DocumentsPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
