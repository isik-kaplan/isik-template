import { looks } from '@/__tests__/support/looks'
import LibraryPage from '@/app/admin/libraries/[key]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test', ATTACHMENTS: { ENABLED: true } } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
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
  {
    key: 'legal',
    label: 'Legal documents',
    content_types: ['image/png', 'image/jpeg'],
    max_size: 10 * 1024 * 1024,
    sweep_after: 86400,
    add_permission: 'attachments:manage:attachment',
    files: 2,
    size: 3072,
  },
  {
    key: 'open/shared',
    label: 'Open',
    content_types: null,
    max_size: null,
    sweep_after: null,
    add_permission: null,
    files: 0,
    size: 0,
  },
]
const FILE = { id: 'a1', name: 'logo.png', content_type: 'image/png', size: 1536, unused_since: null }
const page = (key: string, asked: Record<string, string> = {}) =>
  LibraryPage({ params: Promise.resolve({ key }), searchParams: Promise.resolve(asked) })
// Each row of the rules, as its label and what it says.
const rules = () =>
  [...document.querySelectorAll('.divide-y > div')].map((row) => [...row.children].map((c) => c.textContent))

describe('LibraryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    attachmentLibraries.mockResolvedValue({ data: LIBRARIES })
    attachments.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          FILE,
          {
            ...FILE,
            id: 'a2',
            name: 'terms.pdf',
            content_type: 'application/pdf',
            unused_since: '2026-12-01T10:00:00Z',
          },
        ],
      },
    })
  })

  it('shows its rules, and its own files filtered and paged as asked', async () => {
    // Another library asked for in the address changes nothing.
    render(await page('legal', { unused: 'false', page: '2', library: 'open/shared' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        "File |  |  | hover:underline",
        "Type |  | text-muted-foreground | ",
        "Size |  |  | ",
        "Use |  |  | ",
      ]
    `)

    expect(attachments).toHaveBeenCalledWith(expect.objectContaining({ library: 'legal', unused: false, page: 2 }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Legal documents')
    expect(screen.getByRole('link', { name: 'All libraries' }).getAttribute('href')).toBe('/libraries')
    expect(rules()).toEqual([
      ['Name in code', 'legal'],
      ['Takes', 'image/png, image/jpeg'],
      ['Largest file', 'Up to 10 MB'],
      ['Unused files', 'Swept after 1 day'],
      ['Who adds', 'attachments:manage:attachment'],
      ['Holds', '2 files, 3 kB'],
    ])
    expect(
      screen.getByText('filters content_type(Type|Any)=image/*:Images unused(Use|Any)=true:Unused/false:In use')
    ).toBeTruthy()
    const table = within(screen.getByRole('region', { name: 'Files' }))
    expect(table.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'File',
      'Type',
      'Size',
      'Use',
    ])
    const rows = table.getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['logo.png', 'image/png', '1.5 kB', 'In use'],
      ['terms.pdf', 'application/pdf', '1.5 kB', 'Unused since Dec 1, 2026'],
    ])
    expect(within(rows[1]).getByRole('link').getAttribute('href')).toBe('/attachments/a2')
    // A picture gets a thumbnail from the API's host; anything else a blank square.
    expect(rows[0].querySelector('img')?.getAttribute('src')).toBe('http://api.example.test/v0/attachments/a1/file/')
    expect(rows[1].querySelector('img')).toBeNull()
    expect(screen.getByText('pages 2')).toBeTruthy()
  })

  it('reads its key from the address, says what it does not limit, and copes with nothing answered', async () => {
    attachments.mockResolvedValue({ data: undefined })

    render(await page('open%2Fshared'))

    expect(attachments).toHaveBeenCalledWith(expect.objectContaining({ library: 'open/shared' }))
    expect(rules()).toEqual([
      ['Name in code', 'open/shared'],
      ['Takes', 'Any type'],
      ['Largest file', 'Any size'],
      ['Unused files', 'Kept'],
      ['Who adds', 'Anybody'],
      ['Holds', '0 files, 0B'],
    ])
    expect(screen.getByText('No files yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })

  it('says when no file matches the filters asked for', async () => {
    attachments.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page('legal', { unused: 'true' }))

    expect(screen.getByText('No file matches these filters.')).toBeTruthy()
  })

  it.each([
    ['nobody asking', () => me.mockResolvedValue({ data: undefined })],
    ['somebody not staff', () => me.mockResolvedValue({ data: { is_staff: false, permissions: [] } })],
    ['a library nobody declared', () => attachmentLibraries.mockResolvedValue({ data: LIBRARIES.slice(1) })],
    ['no libraries answered', () => attachmentLibraries.mockResolvedValue({ data: undefined })],
  ])('is not found for %s', async (_case, given) => {
    given()
    await expect(page('legal')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(attachments).not.toHaveBeenCalled()
  })
})
