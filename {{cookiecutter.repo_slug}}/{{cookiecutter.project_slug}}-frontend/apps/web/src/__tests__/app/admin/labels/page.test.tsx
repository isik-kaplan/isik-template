import { looks } from '@/__tests__/support/looks'
import LabelsPage from '@/app/admin/labels/page'

import { render, screen } from '@testing-library/react'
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
const labels = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, labels }) }))

const page = (asked: Record<string, string> = {}) => LabelsPage({ searchParams: Promise.resolve(asked) })
const links = () => screen.queryAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])

describe('LabelsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: true, permissions: [] } })
    labels.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [{ id: 'l1', slug: 'test-account', name: 'Possible test account', reason: 'Signs up by itself.' }],
      },
    })
  })

  it.each([{ data: undefined }, { data: { is_staff: false, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who does not read everybody',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(labels).not.toHaveBeenCalled()
    }
  )

  it('lists each label with why, leading to it and to the people who have it', async () => {
    render(await page({ page: '2' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Name (sorts) |  |  | font-medium hover:underline",
        "Reason |  | whitespace-normal text-muted-foreground | ",
        "People |  |  | hover:underline",
      ]
    `)

    expect(labels).toHaveBeenCalledWith({ page: 2, page_size: 25 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Labels')
    expect(screen.getByRole('region', { name: 'Labels' })).toBeTruthy()
    expect(screen.getByTestId('description').textContent).toContain('A label never changes what somebody may do.')
    expect(screen.getByText('Signs up by itself.')).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Name',
      'Reason',
      'People',
    ])
    expect(links()).toEqual([
      ['New label', '/labels/new'],
      ['Possible test account', '/labels/l1'],
      ['See people', '/people?labels=test-account'],
    ])
    expect(ResourcePaginator).toHaveBeenCalledWith(expect.objectContaining({ asked: { page: '2' }, totalPages: 2 }))
  })

  it('searches and sorts on the server, and says nothing matched when nothing does', async () => {
    labels.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ search: ' te ', ordering: '-name' }))

    expect(labels).toHaveBeenCalledWith({ search: 'te', ordering: '-name', page: 1, page_size: 25 })
    expect(screen.getByText('No label matches.')).toBeTruthy()
    expect((screen.getByLabelText('Search') as HTMLInputElement).placeholder).toBe('Label name')

    await page({ ordering: 'created_at' })
    expect(labels).toHaveBeenLastCalledWith({ ordering: 'created_at', page: 1, page_size: 25 })
  })

  it('leads staff who may not change them to the people alone', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.getByText('Possible test account')).toBeTruthy()
    expect(links()).toEqual([['See people', '/people?labels=test-account']])
  })

  it('says so when there are none, or the answer had none', async () => {
    labels.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByText('No labels yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })
})
