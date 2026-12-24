import EveryonePage from '@/app/admin/features/everyone/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/FeatureChangesForm', () => ({
  FeatureChangesForm: ({ changes, mayChange }: { changes: { feature: string | null }; mayChange: boolean }) => (
    <p data-testid="changes">
      changes of {changes.feature ?? 'nobody'}, {mayChange ? 'to change' : 'to read'}
    </p>
  ),
}))
const me = vi.fn()
const featureChanges = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, featureChanges }) }))

describe('EveryonePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    featureChanges.mockResolvedValue({ data: { feature: null, effects: [{ key: 'k' }] } })
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
  })

  it('shows what people get without any feature, with a way back to the list', async () => {
    render(await EveryonePage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Everyone')
    expect(screen.getByTestId('description').textContent).toBe('What people get without any feature.')
    const back = screen.getByRole('link', { name: 'Back to features' })
    expect(back.getAttribute('href')).toBe('/features')
    const panel = screen.getByRole('region', { name: 'What everyone gets' })
    expect(within(panel).getByTestId('changes').textContent).toBe('changes of nobody, to read')
    expect(featureChanges).toHaveBeenCalledWith()
  })

  it('is changed only by whoever may grant', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: ['features:grant:feature'] } })
    render(await EveryonePage())
    expect(screen.getByTestId('changes').textContent).toBe('changes of nobody, to change')
  })

  it.each([
    ['nobody signed in', { data: undefined }, undefined],
    [
      'somebody who may not see features',
      { data: { is_staff: false, is_superuser: false, permissions: [] } },
      undefined,
    ],
    ['a project with no effects', undefined, { data: { feature: null, effects: [] } }],
    ['values that could not be read', undefined, { data: undefined }],
  ])('is not found for %s', async (_, who, baseline) => {
    if (who) me.mockResolvedValue(who)
    if (baseline) featureChanges.mockResolvedValue(baseline)
    await expect(EveryonePage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
