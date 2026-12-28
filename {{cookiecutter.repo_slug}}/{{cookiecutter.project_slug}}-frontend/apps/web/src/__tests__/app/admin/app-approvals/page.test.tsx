import { looks } from '@/__tests__/support/looks'
import ApplicationReviewsPage from '@/app/admin/app-approvals/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the sortable headers and the bulk actions, which are client components on the page.
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({
    specs,
  }: {
    specs: {
      name: string
      label?: string
      anyLabel?: string
      placeholder?: string
      options?: { value: string; label: string }[]
      fields?: string[]
    }[]
  }) => (
    <p>
      filters{' '}
      {specs
        .map(
          (spec) =>
            `${spec.name}(${spec.label ?? ''}|${spec.anyLabel ?? ''}${spec.placeholder ? `|${spec.placeholder}` : ''})=${(spec.fields ?? (spec.options ?? []).map((option) => `${option.value}:${option.label}`)).join('/')}`
        )
        .join(' ')}
    </p>
  ),
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <p>pages {totalPages}</p>,
}))
const me = vi.fn()
const oauthApplicationReviews = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, oauthApplicationReviews }) }))

const page = (asked: Record<string, string> = {}) => ApplicationReviewsPage({ searchParams: Promise.resolve(asked) })

const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent)

describe('ApplicationReviewsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_superuser: true, applications_on: true } })
    oauthApplicationReviews.mockResolvedValue({
      data: { total_pages: 2, results: [{ id: 7, name: 'Acme', approval: 'pending', owner: 'bob' }] },
    })
  })

  it.each([{ data: undefined }, { data: { is_superuser: false } }])(
    'is not found for anybody but a superuser',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(oauthApplicationReviews).not.toHaveBeenCalled()
    }
  )

  it('lists every application with where it stands and whose it is, narrowed by the address bar', async () => {
    render(await page({ approval: 'pending' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Name (sorts) |  |  | font-medium hover:underline",
        "Status (sorts) |  |  | text-xs font-medium whitespace-nowrap text-secondary-foreground",
        "Owner |  |  | ",
      ]
    `)

    expect(oauthApplicationReviews).toHaveBeenCalledWith({ approval: 'pending', page: 1, page_size: 25 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('App approvals')
    // The table sits in a panel named as the page is.
    expect(screen.getByRole('region', { name: 'App approvals' })).toBeTruthy()
    expect(screen.getByTestId('description').textContent).toBe(
      'Every app registered here, the ones waiting for an answer first.'
    )
    // The admin's navigation is the way back, so a list has no link of its own.
    expect(screen.queryByRole('link', { name: 'Back to home' })).toBeNull()
    expect(
      screen.getByText(
        'filters search(Search||App name or owner)= approval(Standing|Any)=pending:Waiting for approval/approved:Approved/' +
          'disabled:Switched off/withdrawn:Withdrawn ordering(|)=name/approval/created'
      )
    ).toBeTruthy()
    expect(screen.getByText('pages 2')).toBeTruthy()
    const acme = screen.getByRole('link', { name: 'Acme' })
    expect(acme.getAttribute('href')).toBe('/app-approvals/7')
    const row = within(acme.closest('tr') as HTMLElement)
    expect(row.getByText('Waiting for approval')).toBeTruthy()
    expect(row.getByText('bob')).toBeTruthy()
    expect(headers()).toEqual(['Name', 'Status', 'Owner'])
  })

  it.each([{ data: { total_pages: 0, results: [] } }, { data: undefined }])(
    'says when there is none',
    async (answer) => {
      oauthApplicationReviews.mockResolvedValue(answer)

      render(await page())

      expect(screen.getByText('No apps.')).toBeTruthy()
      expect(screen.getByText('pages 0')).toBeTruthy()
    }
  )

  it('says none match while a filter narrows the list', async () => {
    oauthApplicationReviews.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ approval: 'withdrawn' }))

    expect(screen.getByText('No apps match these filters.')).toBeTruthy()
  })
})
