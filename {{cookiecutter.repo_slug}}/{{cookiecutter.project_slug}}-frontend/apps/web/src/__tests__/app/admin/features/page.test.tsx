import FeaturesPage from '@/app/admin/features/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/GrantFeatureDialog', () => ({
  GrantFeatureDialog: ({ declared }: { declared: unknown[] }) => <button>Grant one of {declared.length}</button>,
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

const STAFF = { data: { is_staff: true, is_superuser: false, permissions: [] } }

describe('FeaturesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    featureChanges.mockResolvedValue({ data: { feature: null, effects: [{ key: 'k' }] } })
    me.mockResolvedValue(STAFF)
    declaredFeatures.mockResolvedValue({
      data: [
        { name: 'webhooks', label: 'Webhooks', description: 'Send your notifications.', holders: 3 },
        { name: 'beta', label: 'Beta', description: '', holders: 0 },
      ],
    })
    featureGrants.mockResolvedValue({
      data: {
        results: [
          {
            id: 'g1',
            holder: 'u2',
            holder_email: 'bob@x.test',
            feature: 'webhooks',
            source: 'staff',
            expires_at: '2027-01-02T00:00:00Z',
            status: 'active',
          },
          {
            id: 'g2',
            holder: 'u3',
            holder_email: 'cy@x.test',
            feature: 'gone',
            source: 'trial',
            expires_at: null,
            status: 'revoked',
          },
        ],
      },
    })
  })

  it('lists the declared features with their holders, and the latest grants with whose they are', async () => {
    render(await FeaturesPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Features')
    expect(screen.getByTestId('description').textContent).toBe(
      'What people can be granted beyond the basics, and who holds it now.'
    )
    const declared = screen.getByRole('region', { name: 'Declared features' })
    expect(
      within(declared)
        .getAllByRole('columnheader')
        .map((header) => header.textContent)
    ).toEqual(['Feature', 'Holders'])
    const cells = within(declared).getAllByRole('cell')
    expect(cells.map((cell) => cell.textContent)).toEqual(['WebhooksSend your notifications.', '3', 'Beta', '0'])
    // A description gets a line of its own; a feature without one gets no empty line.
    expect(within(cells[0]).getByText('Send your notifications.').tagName).toBe('SPAN')
    expect(cells[2].querySelectorAll('span')).toHaveLength(0)
    // Each opens its own page, listing every grant of it.
    expect(
      within(declared)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/features/webhooks', '/features/beta'])
    const grants = within(screen.getByRole('region', { name: 'Recent grants' }))
      .getAllByRole('row')
      .slice(1)
    expect(
      grants.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      ['bob@x.test', 'Webhooks', 'Staff', 'Jan 2, 2027', 'Active'],
      ['cy@x.test', 'gone', 'Trial', 'No end', 'Revoked'],
    ])
    expect(
      within(screen.getByRole('region', { name: 'Recent grants' }))
        .getAllByRole('columnheader')
        .map((header) => header.textContent)
    ).toEqual(['Person', 'Feature', 'Source', 'Until', 'Status'])
    // An active grant stands out; any other is outlined.
    expect(screen.getByText('Active').className).toContain('bg-secondary')
    expect(screen.getByText('Revoked').className).toContain('border-border')
    expect(screen.getByText('Revoked').className).not.toContain('bg-secondary')
    expect(screen.getByRole('link', { name: 'bob@x.test' }).getAttribute('href')).toBe('/people/u2')
    expect(featureGrants).toHaveBeenCalledWith({ page_size: 50 })
  })

  it('says so when nothing is declared or granted, and when the backend answers nothing', async () => {
    declaredFeatures.mockResolvedValue({ data: undefined })
    featureGrants.mockResolvedValue({ data: undefined })

    render(await FeaturesPage())

    expect(screen.getByText('This project declares no features.')).toBeTruthy()
    expect(screen.getByText('Nothing has been granted yet.')).toBeTruthy()
  })

  it('shows what holding nothing gives where there are effects, for whoever may grant to change', async () => {
    render(await FeaturesPage())
    expect(featureChanges).toHaveBeenCalledWith()
    expect(
      within(screen.getByRole('region', { name: 'What holding nothing gives' })).getByTestId('changes').textContent
    ).toBe('changes of nothing, to read')

    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: ['features:grant:feature'] } })
    document.body.innerHTML = ''
    render(await FeaturesPage())
    expect(screen.getByTestId('changes').textContent).toBe('changes of nothing, to change')
  })

  it.each([
    ['no effect is declared', { data: { feature: null, effects: [] } }],
    ['the baseline could not be read', { data: undefined }],
  ])('leaves the baseline out when %s', async (_, answer) => {
    featureChanges.mockResolvedValue(answer)
    render(await FeaturesPage())
    expect(screen.queryByTestId('changes')).toBeNull()
  })

  it('offers a grant, of any declared feature to anybody, only to whoever may grant', async () => {
    render(await FeaturesPage())
    expect(screen.queryByRole('button', { name: /^Grant/ })).toBeNull()

    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: ['features:grant:feature'] } })
    render(await FeaturesPage())
    expect(screen.getByRole('button', { name: 'Grant one of 2' })).toBeTruthy()

    // The dialog itself shows nothing while none is declared.
    declaredFeatures.mockResolvedValue({ data: [] })
    document.body.innerHTML = ''
    render(await FeaturesPage())
    expect(screen.getByRole('button', { name: 'Grant one of 0' })).toBeTruthy()
  })

  it('is not found for somebody who may not see the features', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(FeaturesPage()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(FeaturesPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
