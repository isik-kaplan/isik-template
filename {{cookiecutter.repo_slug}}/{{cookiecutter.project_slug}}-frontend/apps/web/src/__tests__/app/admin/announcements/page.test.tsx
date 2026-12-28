import { looks as columns } from '@/__tests__/support/looks'
import AnnouncementsPage from '@/app/admin/announcements/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
const ResourcePaginator = vi.fn(async ({ totalPages }: { totalPages: number }) => <p>pages {totalPages}</p>)
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: (props: { totalPages: number }) => ResourcePaginator(props),
}))
const me = vi.fn()
const oneOffNotices = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, oneOffNotices }) }))

const page = (asked: Record<string, string> = {}) => AnnouncementsPage({ searchParams: Promise.resolve(asked) })
const cells = (name: string) =>
  within(screen.getByRole('link', { name }).closest('tr') as HTMLElement)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

describe('AnnouncementsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: true, permissions: [] } })
    oneOffNotices.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          { id: 'n1', title: 'Soon', status: 'draft', sending_from: null, reached: 0 },
          { id: 'n2', title: 'Down on Sunday', status: 'sent', sending_from: '2026-03-04T12:00:00Z', reached: 41 },
        ],
      },
    })
  })

  it.each([{ data: undefined }, { data: { is_staff: false, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who is neither staff nor may send',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(oneOffNotices).not.toHaveBeenCalled()
    }
  )

  it('lists each with how far it is, when it went out and to how many, a draft with neither', async () => {
    render(await page({ page: '2' }))
    expect(columns()).toMatchInlineSnapshot(`
      [
        "Title (sorts) |  | whitespace-normal | font-medium hover:underline",
        "Status |  |  | text-xs font-medium whitespace-nowrap text-foreground",
        "Sent on (sorts) |  | text-muted-foreground | ",
        "People |  | text-muted-foreground | ",
      ]
    `)

    expect(oneOffNotices).toHaveBeenCalledWith({ page: 2, page_size: 25 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Announcements')
    expect(screen.getByRole('region', { name: 'Announcements' })).toBeTruthy()
    expect(screen.getByTestId('description').textContent).toContain("People who join later don't get it.")
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Title',
      'Status',
      'Sent on',
      'People',
    ])
    expect(cells('Soon')).toEqual(['Soon', 'Draft', '', ''])
    const [title, status, sent, people] = cells('Down on Sunday')
    expect([title, status, people]).toEqual(['Down on Sunday', 'Sent', '41'])
    const looks = (name: string) => screen.getByText(name, { selector: 'td *' }).dataset.variant
    expect([looks('Draft'), looks('Sent')]).toEqual(['outline', 'secondary'])
    expect(sent).toMatch(/^Mar 4, 2026, /)
    expect(screen.getByRole('link', { name: 'Soon' }).getAttribute('href')).toBe('/announcements/n1')
    expect(screen.getByRole('link', { name: 'New announcement' }).getAttribute('href')).toBe('/announcements/new')
    expect(ResourcePaginator).toHaveBeenCalledWith(expect.objectContaining({ asked: { page: '2' }, totalPages: 2 }))
  })

  it('searches, narrows and sorts on the server, and says nothing matched when nothing does', async () => {
    oneOffNotices.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ search: ' su ', status: 'sending', ordering: '-sending_from' }))

    expect(oneOffNotices).toHaveBeenCalledWith({
      search: 'su',
      status: 'sending',
      ordering: '-sending_from',
      page: 1,
      page_size: 25,
    })
    expect(screen.getByText('No announcement matches.')).toBeTruthy()
    expect((screen.getByLabelText('Search') as HTMLInputElement).placeholder).toBe('Words in it')
    expect([...(screen.getByLabelText('Status') as HTMLSelectElement).options].map((option) => option.text)).toEqual([
      'Any',
      'Draft',
      'Being sent',
      'Sent',
    ])
    await page({ ordering: 'title' })
    expect(oneOffNotices).toHaveBeenLastCalledWith({ ordering: 'title', page: 1, page_size: 25 })
  })

  it('offers staff who may not send no new one, and says so when there are none', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    oneOffNotices.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.queryByRole('link', { name: 'New announcement' })).toBeNull()
    expect(screen.getByText('No announcements yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })
})
