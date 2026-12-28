import { bulkActsOffered, looks } from '@/__tests__/support/looks'
import AttachmentsPage from '@/app/admin/attachments/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test', ATTACHMENTS: { ENABLED: true } } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the bulk actions, a client component on the page.
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/UploadAttachmentButton', () => ({
  UploadAttachmentButton: ({ libraries }: { libraries: { key: string }[] }) => (
    <p>upload into {libraries.map((library) => library.key).join('/')}</p>
  ),
}))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({
    specs,
  }: {
    specs: { name: string; label: string; anyLabel: string; options: { value: string; label: string }[] }[]
  }) => (
    <p>
      filters{' '}
      {specs
        .map(
          (spec) =>
            `${spec.name}(${spec.label}|${spec.anyLabel ?? ''})=${(spec.options ?? []).map((o) => `${o.value}:${o.label}`).join('/')}`
        )
        .join(' ')}
    </p>
  ),
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <p>pages {totalPages}</p>,
}))
const me = vi.fn()
const attachments = vi.fn()
const attachmentLibraries = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, attachments, attachmentLibraries }) }))

const LIBRARIES = [
  { key: 'legal', label: 'Legal documents' },
  { key: 'shared', label: 'Shared' },
]
const file = (fields: object) => ({
  id: 'a1',
  name: 'logo.png',
  alt: '',
  content_type: 'image/png',
  size: 1536,
  libraries: ['legal', 'gone'],
  unused_since: null,
  ...fields,
})
const page = (asked: Record<string, string> = {}) => AttachmentsPage({ searchParams: Promise.resolve(asked) })

describe('AttachmentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({
      data: { is_staff: true, is_superuser: false, permissions: ['attachments:manage:attachment'] },
    })
    attachmentLibraries.mockResolvedValue({ data: LIBRARIES })
    attachments.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          file({}),
          file({
            id: 'a2',
            name: 'terms.pdf',
            content_type: 'application/pdf',
            unused_since: '2026-12-01T10:00:00Z',
            libraries: [],
          }),
        ],
      },
    })
  })

  it('lists each file with its thumbnail, libraries, type, size and use, filtered and paged as asked', async () => {
    render(await page({ library: 'legal', unused: 'false', page: '2' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        " |  |  | ",
        "File |  |  | hover:underline",
        "Libraries |  |  | ",
        "Type |  | text-muted-foreground | ",
        "Size |  |  | ",
        "Use |  |  | ",
      ]
    `)
    expect(bulkActsOffered()).toMatchInlineSnapshot(`
      [
        "Delete",
      ]
    `)

    expect(attachments).toHaveBeenCalledWith(expect.objectContaining({ library: 'legal', unused: false, page: 2 }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Attachments')
    expect(screen.getByTestId('description').textContent).toBe(
      'Every file a document shows or could show, with the libraries it sits in.'
    )
    expect(screen.getByRole('region', { name: 'Attachments' })).toBeTruthy()
    expect(
      screen.getByText(
        'filters library(Library|Any)=legal:Legal documents/shared:Shared content_type(Type|Any)=image/*:Images ' +
          'unused(Use|Any)=true:Unused/false:In use'
      )
    ).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      '',
      'File',
      'Libraries',
      'Type',
      'Size',
      'Use',
    ])
    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['', 'logo.png', 'Legal documentsgone', 'image/png', '1.5 kB', 'In use'],
      ['', 'terms.pdf', '', 'application/pdf', '1.5 kB', 'Unused since Dec 1, 2026'],
    ])
    // Only a file nothing shows can be deleted, so only those are picked.
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Pick every row on this page',
      'Pick terms.pdf',
    ])
    expect(within(rows[0]).getByRole('link').getAttribute('href')).toBe('/attachments/a1')
    // A picture gets a thumbnail from the API's host; anything else a blank square.
    expect(rows[0].querySelector('img')?.getAttribute('src')).toBe('http://api.example.test/v0/attachments/a1/file/')
    expect(rows[1].querySelector('img')).toBeNull()
    expect(screen.getByText('upload into legal/shared')).toBeTruthy()
    expect(screen.getByText('pages 2')).toBeTruthy()
  })

  it('offers no upload to staff without the permission, and copes with nothing answered', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    attachmentLibraries.mockResolvedValue({ data: undefined })
    attachments.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.queryByText(/upload into/)).toBeNull()
    expect(screen.getByText('No files yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })

  it('says when no file matches the filters asked for', async () => {
    attachments.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ unused: 'true' }))

    expect(screen.getByText('No file matches these filters.')).toBeTruthy()
  })

  it.each([
    ['nobody asking', { data: undefined }],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }],
  ])('is not found for %s', async (_case, asking) => {
    me.mockResolvedValue(asking)
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
