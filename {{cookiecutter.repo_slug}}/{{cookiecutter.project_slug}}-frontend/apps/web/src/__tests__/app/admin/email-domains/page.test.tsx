import { looks } from '@/__tests__/support/looks'
import EmailDomainsPage from '@/app/admin/email-domains/page'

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
const emailDomainLists = vi.fn()
const siteSettings = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, emailDomainLists, siteSettings }) }))

const page = (asked: Record<string, string> = {}) => EmailDomainsPage({ searchParams: Promise.resolve(asked) })
const list = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  effect: 'refuse',
  url: '',
  domain_count: 0,
  fetched_at: null,
  problem: '',
  ...more,
})
const answer = (...results: object[]) => emailDomainLists.mockResolvedValue({ data: { total_pages: 2, results } })
const refusing = (site: boolean, fixed: boolean | null = null) =>
  siteSettings.mockResolvedValue({
    data: { refuse_temporary_emails: site, fixed: { refuse_temporary_emails: fixed } },
  })
const OFF = /^Temporary addresses are let in at the moment/
const NOTHING = /no list names a domain to refuse yet/

describe('EmailDomainsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: true, permissions: [] } })
    refusing(true)
    answer(list('d1', 'Ours', { domain_count: 12_345 }))
  })

  it.each([{ data: undefined }, { data: { is_staff: false, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who does not see the settings',
    async (nobody) => {
      me.mockResolvedValue(nobody)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(emailDomainLists).not.toHaveBeenCalled()
    }
  )

  it('lists each with what it does, how many domains it holds and where they come from', async () => {
    const url = 'https://lists.example.test/all.txt'
    answer(
      list('d1', 'Ours', { domain_count: 12_345 }),
      list('d2', 'Partners', { effect: 'allow', domain_count: 1 }),
      list('d3', 'Theirs', { url, domain_count: 7, fetched_at: '2026-12-26T01:15:00Z', problem: 'It answered 404.' }),
      list('d4', 'New', { url })
    )

    render(await page({ page: '2' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Name |  |  | font-medium hover:underline",
        "What it does |  |  | ",
        "Domains |  |  | ",
        "Where the domains come from |  | whitespace-normal | ",
      ]
    `)

    expect(emailDomainLists).toHaveBeenCalledWith({ page: 2, page_size: 25 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Email domains')
    expect(screen.getByRole('region', { name: 'Email domains' })).toBeTruthy()
    expect(screen.getByTestId('description').textContent).toMatch(/^Which email domains nobody may sign up with/)
    const [head, ...rows] = screen.getAllByRole('row')
    expect(
      within(head)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual(['Name', 'What it does', 'Domains', 'Where the domains come from'])
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['Ours', 'Refuse', '12,345', 'Typed in here'],
      ['Partners', 'Always allow', '1', 'Typed in here'],
      ['Theirs', 'Refuse', '7', `${url}Read Dec 26, 2026, 1:15 AM UTCIt answered 404.`],
      ['New', 'Refuse', '0', `${url}Not read yet`],
    ])
    expect(screen.getByText('It answered 404.').className).toContain('bg-destructive')
    expect(screen.getByRole('link', { name: 'Ours' }).getAttribute('href')).toBe('/email-domains/d1')
    expect(screen.getByRole('link', { name: 'New list' }).getAttribute('href')).toBe('/email-domains/new')
    expect(screen.queryByRole('status')).toBeNull()
    expect(ResourcePaginator).toHaveBeenCalledWith(expect.objectContaining({ asked: { page: '2' }, totalPages: 2 }))
  })

  it('shows staff who may not change them the lists alone', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page())

    expect(screen.getByText('Ours')).toBeTruthy()
    expect(screen.queryAllByRole('link')).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('link', { name: 'New list' })).toBeNull()
  })

  it.each([
    ['the site settings', false, null],
    ['the environment, whatever the site settings say', true, false],
  ])('says the lists are not used while %s let everybody in, and where to change that', async (_who, site, fixed) => {
    refusing(site, fixed)

    render(await page())

    const said = screen.getByRole('status')
    expect(said.textContent).toMatch(OFF)
    expect(said.textContent).toMatch(/Change that in Site settings$/)
    expect(within(said).getByRole('link', { name: 'Site settings' }).getAttribute('href')).toBe('/settings')
  })

  it.each([
    ['no list at all', []],
    [
      'only empty ones, and one that allows',
      [list('d1', 'Empty'), list('d2', 'Allow', { effect: 'allow', domain_count: 3 })],
    ],
  ])('says nothing is refused with %s', async (_case, lists) => {
    answer(...lists)
    render(await page())

    expect(screen.getByRole('status').textContent).toMatch(NOTHING)
  })

  it.each([
    ['a search that finds none', { search: 'x' }, undefined],
    ['settings that could not be read', {}, () => siteSettings.mockResolvedValue({ data: undefined })],
    ['lists that could not be read', {}, () => emailDomainLists.mockResolvedValue({ data: undefined })],
  ])('claims nothing from %s', async (_case, asked, failing) => {
    answer()
    failing?.()

    render(await page(asked))

    expect(screen.queryByRole('status')).toBeNull()
  })

  it('searches on the server, and says which kind of nothing it found', async () => {
    emailDomainLists.mockResolvedValue({ data: undefined })

    const { unmount } = render(await page({ search: ' te ' }))
    expect(emailDomainLists).toHaveBeenCalledWith({ search: 'te', page: 1, page_size: 25 })
    expect(screen.getByText('No list matches.')).toBeTruthy()
    expect((screen.getByLabelText('Search') as HTMLInputElement).placeholder).toBe('List name')
    unmount()

    render(await page())
    expect(screen.getByText('No lists yet.')).toBeTruthy()
    expect(screen.getByText('pages 0')).toBeTruthy()
  })
})
