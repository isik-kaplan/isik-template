import { looks } from '@/__tests__/support/looks'
import FeaturePage from '@/app/admin/features/[name]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: unknown }) => <pre data-testid="filters">{JSON.stringify(specs)}</pre>,
}))
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: async ({ totalPages }: { totalPages: number }) => <nav>pages {totalPages}</nav>,
}))
vi.mock('@/components/app-admin/GrantFeatureForm', () => ({
  GrantFeatureForm: ({ declared }: { declared: { name: string }[] }) => (
    <button type="button">grant {declared.map((each) => each.name).join(',')}</button>
  ),
}))
vi.mock('@/components/app-admin/FeatureChangesForm', () => ({
  FeatureChangesForm: ({ changes, mayChange }: { changes: { feature: string | null }; mayChange: boolean }) => (
    <p data-testid="changes">
      changes of {changes.feature ?? 'nothing'}, {mayChange ? 'to change' : 'to read'}
    </p>
  ),
}))
const me = vi.fn()
const featureChanges = vi.fn()
const declaredFeatures = vi.fn()
const featureGrants = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, declaredFeatures, featureGrants, featureChanges }) }))

const GRANTER = { is_staff: false, is_superuser: false, permissions: ['features:grant:feature'] }
const DECLARED = [
  { name: 'beta.tools', label: 'Beta tools', description: 'Early features.', holders: 2 },
  { name: 'webhooks', label: 'Webhooks', description: '', holders: 1 },
]
const page = (name = 'beta.tools', asked: Record<string, string> = {}) =>
  FeaturePage({ params: Promise.resolve({ name: encodeURIComponent(name) }), searchParams: Promise.resolve(asked) })

describe('FeaturePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    featureChanges.mockResolvedValue({ data: { feature: 'beta.tools', effects: [] } })
    me.mockResolvedValue({ data: GRANTER })
    declaredFeatures.mockResolvedValue({ data: DECLARED })
    featureGrants.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          {
            id: 'g1',
            holder: 'u2',
            holder_email: 'bob@x.test',
            feature: 'beta.tools',
            source: 'staff',
            expires_at: '2027-01-02T00:00:00Z',
            status: 'active',
          },
          {
            id: 'g2',
            holder: 'u3',
            holder_email: 'cy@x.test',
            feature: 'beta.tools',
            source: 'trial',
            expires_at: null,
            status: 'revoked',
          },
        ],
      },
    })
  })

  it('says what the feature is and lists every grant of it a page at a time, with a way to grant it', async () => {
    render(await page('beta.tools', { status: 'active' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Person |  |  | font-medium hover:underline",
        "Source |  | text-muted-foreground | ",
        "Until |  |  | ",
        "Status |  |  | text-xs font-medium whitespace-nowrap text-secondary-foreground",
      ]
    `)

    expect(featureGrants).toHaveBeenCalledWith(
      expect.objectContaining({ feature__name: 'beta.tools', status: 'active' })
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Beta tools')
    expect(screen.getByTestId('description').textContent).toBe('Early features.')
    expect(screen.getByRole('link', { name: 'Back to features' }).getAttribute('href')).toBe('/features')
    expect(JSON.parse(screen.getByTestId('filters').textContent!)).toEqual([
      {
        name: 'status',
        label: 'Status',
        anyLabel: 'Any',
        options: [
          { value: 'active', label: 'Active' },
          { value: 'revoked', label: 'Revoked' },
        ],
        kind: 'one',
      },
    ])
    const grants = screen.getByRole('region', { name: 'Grants - 2 holders now' })
    expect(
      within(grants)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => cell.textContent)
        )
    ).toEqual([
      ['bob@x.test', 'Staff', 'Jan 2, 2027', 'Active'],
      ['cy@x.test', 'Trial', 'No end', 'Revoked'],
    ])
    expect(
      within(grants)
        .getAllByRole('columnheader')
        .map((header) => header.textContent)
    ).toEqual(['Person', 'Source', 'Until', 'Status'])
    // An active grant stands out; any other is outlined.
    expect(within(grants).getByText('Active').className).toContain('bg-secondary')
    expect(within(grants).getByText('Revoked').className).toContain('border-border')
    expect(within(grants).getByText('Revoked').className).not.toContain('bg-secondary')
    expect(within(grants).getByRole('link', { name: 'bob@x.test' }).getAttribute('href')).toBe('/people/u2')
    expect(screen.getByRole('button', { name: 'grant beta.tools' })).toBeTruthy()
    expect(screen.getByText('pages 2')).toBeTruthy()
    expect(featureChanges).toHaveBeenCalledWith('beta.tools')
    expect(
      within(screen.getByRole('region', { name: 'What this feature changes' })).getByTestId('changes').textContent
    ).toBe('changes of beta.tools, to change')
  })

  it('says nobody holds it yet, or that no grant matches the filter', async () => {
    featureGrants.mockResolvedValue({ data: undefined })
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })

    render(await page('webhooks'))

    expect(screen.getByRole('region', { name: 'Grants - 1 holder now' })).toBeTruthy()
    expect(screen.getByText('Nothing has been granted yet.')).toBeTruthy()
    // Staff read it; only a granter grants it, or changes what it gives.
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByTestId('changes').textContent).toBe('changes of beta.tools, to read')
    expect(screen.queryByTestId('description')).toBeNull()

    featureChanges.mockResolvedValue({ data: undefined })
    render(await page('webhooks', { status: 'revoked' }))

    expect(screen.getByText('No grant matches.')).toBeTruthy()
    // What it changes could not be read: one panel, from the first render, rather than two.
    expect(screen.getAllByTestId('changes')).toHaveLength(1)
  })

  it.each([
    ['nobody', { data: undefined }, 'beta.tools', { data: DECLARED }],
    [
      'somebody who may not see features',
      { data: { is_staff: false, permissions: [] } },
      'beta.tools',
      { data: DECLARED },
    ],
    ['a feature the project does not declare', { data: GRANTER }, 'retired', { data: DECLARED }],
    ['features that could not be read', { data: GRANTER }, 'beta.tools', { data: undefined }],
  ])('is not found for %s', async (_, asker, name, declared) => {
    me.mockResolvedValue(asker)
    declaredFeatures.mockResolvedValue(declared)

    await expect(page(name)).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
