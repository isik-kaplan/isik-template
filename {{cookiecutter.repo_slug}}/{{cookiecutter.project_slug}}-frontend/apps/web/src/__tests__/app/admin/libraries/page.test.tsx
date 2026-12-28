import { looks } from '@/__tests__/support/looks'
import LibrariesPage from '@/app/admin/libraries/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { ATTACHMENTS: { ENABLED: true } } }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
const me = vi.fn()
const attachmentLibraries = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, attachmentLibraries }) }))

describe('LibrariesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, permissions: [] } })
  })

  it('lists each library with what it takes, how it sweeps, who adds, and what it holds', async () => {
    attachmentLibraries.mockResolvedValue({
      data: [
        {
          key: 'legal',
          label: 'Legal documents',
          content_types: ['image/png', 'image/jpeg'],
          max_size: 10 * 1024 * 1024,
          sweep_after: 86400,
          add_permission: 'attachments:manage:attachment',
          files: 1,
          size: 1536,
        },
        {
          key: 'open/shared',
          label: 'Open',
          content_types: null,
          max_size: null,
          sweep_after: null,
          add_permission: null,
          files: 3,
          size: 0,
        },
      ],
    })

    render(await LibrariesPage())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Library |  |  | font-medium hover:underline",
        "Takes |  | whitespace-normal | ",
        "Unused files |  |  | ",
        "Who adds |  | font-mono text-2xs | ",
        "Holds |  |  | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Libraries')
    expect(screen.getByTestId('description').textContent).toBe(
      "Where attachments sit, and each one's rules. Libraries are declared in code, so this is read only."
    )
    expect(screen.getByRole('region', { name: 'Libraries' })).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Libraries' }))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/libraries/legal', '/libraries/open%2Fshared'])
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Library',
      'Takes',
      'Unused files',
      'Who adds',
      'Holds',
    ])
    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      [
        'Legal documentslegal',
        'image/png, image/jpegUp to 10 MB',
        'Swept after 1 day',
        'attachments:manage:attachment',
        '1 file, 1.5 kB',
      ],
      ['Openopen/shared', 'Any typeAny size', 'Kept', 'Anybody', '3 files, 0B'],
    ])
  })

  it('says there are none when nothing answered', async () => {
    attachmentLibraries.mockResolvedValue({ data: undefined })

    render(await LibrariesPage())

    expect(screen.getByText('No libraries are declared.')).toBeTruthy()
  })

  it('is not found for somebody not staff', async () => {
    me.mockResolvedValue({ data: { is_staff: false, permissions: [] } })
    await expect(LibrariesPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
