import LabelPage from '@/app/admin/labels/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/LabelForm', () => ({
  LabelForm: ({ label, etag }: { label: { slug: string }; etag: string }) => (
    <p>
      change {label.slug} at {etag}
    </p>
  ),
}))
const me = vi.fn()
const label = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, label }) }))

const PRESS = { id: 'l1', slug: 'press', name: 'Press' }
const MANAGER = { data: { is_superuser: false, permissions: ['users:manage:user'] } }
const page = () => LabelPage({ params: Promise.resolve({ id: 'l1' }) })
const answered = (data: unknown) => ({ data, response: new Response(null, { headers: { ETag: '"5"' } }) })

describe('LabelPage', () => {
  beforeEach(() => {
    me.mockResolvedValue(MANAGER)
    label.mockResolvedValue(answered(PRESS))
  })

  it('changes the label the address names, against the version read', async () => {
    render(await page())

    expect(label).toHaveBeenCalledWith('l1')
    expect(screen.getByRole('heading').textContent).toBe('Press')
    expect(screen.getByText('change press at "5"')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to labels' }).getAttribute('href')).toBe('/labels')
  })

  it.each([
    ['nobody asking', { data: undefined }, answered(PRESS)],
    ['no such label', MANAGER, answered(undefined)],
    ['staff who only read', { data: { is_staff: true, is_superuser: false, permissions: [] } }, answered(PRESS)],
  ])('is not found for %s', async (_case, asking, read) => {
    me.mockResolvedValue(asking)
    label.mockResolvedValue(read)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
