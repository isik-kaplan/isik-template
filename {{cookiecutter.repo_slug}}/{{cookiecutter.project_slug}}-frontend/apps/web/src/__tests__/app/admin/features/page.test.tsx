import { looks } from '@/__tests__/support/looks'
import FeaturesPage from '@/app/admin/features/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
const me = vi.fn()
const featureChanges = vi.fn()
const declaredFeatures = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, declaredFeatures, featureChanges }) }))

const cells = () => screen.queryAllByRole('cell').map((cell) => cell.textContent)
const links = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'))

describe('FeaturesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    featureChanges.mockResolvedValue({ data: { feature: null, effects: [{ key: 'k' }] } })
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    declaredFeatures.mockResolvedValue({
      data: [
        { name: 'webhooks', label: 'Webhooks', description: 'Send your notifications.', holders: 3 },
        { name: 'beta', label: 'Beta', description: '', holders: 0 },
      ],
    })
  })

  it('lists everyone and each feature with its holders, each opening its own page', async () => {
    render(await FeaturesPage())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Feature |  | whitespace-normal | font-medium hover:underline",
        "Holders | text-right | text-right tabular-nums | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Features')
    expect(screen.getByTestId('description').textContent).toBe(
      'What people can be granted beyond the basics, and who holds it now.'
    )
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'All features' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Feature', 'Holders'])
    expect(cells()).toEqual([
      'EveryoneWhat people get without any feature.',
      '',
      'WebhooksSend your notifications.',
      '3',
      'Beta',
      '0',
    ])
    expect(links()).toEqual(['/features/everyone', '/features/webhooks', '/features/beta'])
    expect(featureChanges).toHaveBeenCalledWith()
    // A description gets a line of its own; a feature without one gets no empty line.
    expect(screen.getByText('Send your notifications.').tagName).toBe('SPAN')
    expect(screen.getAllByRole('cell')[4].querySelectorAll('span')).toHaveLength(0)
  })

  it.each([
    ['no effect is declared', { data: { feature: null, effects: [] } }],
    ['what everyone gets could not be read', { data: undefined }],
  ])('leaves everyone out when %s', async (_, answer) => {
    featureChanges.mockResolvedValue(answer)
    render(await FeaturesPage())
    expect(links()).toEqual(['/features/webhooks', '/features/beta'])
  })

  it('lists the only feature there is beside everyone', async () => {
    declaredFeatures.mockResolvedValue({ data: [{ name: 'beta', label: 'Beta', description: '', holders: 1 }] })
    render(await FeaturesPage())
    expect(links()).toEqual(['/features/everyone', '/features/beta'])
    expect(screen.queryByText('This project declares no features.')).toBeNull()
  })

  it('says so when nothing is declared, unless everyone still gets something', async () => {
    declaredFeatures.mockResolvedValue({ data: undefined })
    const { unmount } = render(await FeaturesPage())
    expect(screen.queryByText('This project declares no features.')).toBeNull()
    expect(links()).toEqual(['/features/everyone'])
    unmount()

    featureChanges.mockResolvedValue({ data: undefined })
    render(await FeaturesPage())
    expect(screen.getByText('This project declares no features.')).toBeTruthy()
  })

  it('is not found for somebody who may not see the features', async () => {
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(FeaturesPage()).rejects.toThrow('NEXT_NOT_FOUND')
    me.mockResolvedValue({ data: undefined })
    await expect(FeaturesPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
