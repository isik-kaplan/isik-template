import EmailDomainListPage from '@/app/admin/email-domains/[id]/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/EmailDomainListForm', () => ({
  EmailDomainListForm: ({ list, etag }: { list: { name: string }; etag: string }) => (
    <p>
      change {list.name} at {etag}
    </p>
  ),
}))
const me = vi.fn()
const emailDomainList = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, emailDomainList }) }))

const OURS = { id: 'd1', name: 'Ours' }
const MANAGER = { data: { is_superuser: false, permissions: ['users:manage:site_settings'] } }
const page = () => EmailDomainListPage({ params: Promise.resolve({ id: 'd1' }) })
const answered = (data: unknown) => ({ data, response: new Response(null, { headers: { ETag: '"5"' } }) })

describe('EmailDomainListPage', () => {
  beforeEach(() => {
    me.mockResolvedValue(MANAGER)
    emailDomainList.mockResolvedValue(answered(OURS))
  })

  it('changes the list the address names, against the version read', async () => {
    render(await page())

    expect(emailDomainList).toHaveBeenCalledWith('d1')
    expect(screen.getByRole('heading').textContent).toBe('Ours')
    expect(screen.getByText('change Ours at "5"')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to email domains' }).getAttribute('href')).toBe('/email-domains')
  })

  it.each([
    ['nobody asking', { data: undefined }, answered(OURS)],
    ['no such list', MANAGER, answered(undefined)],
    ['staff who only read', { data: { is_staff: true, is_superuser: false, permissions: [] } }, answered(OURS)],
  ])('is not found for %s', async (_case, asking, read) => {
    me.mockResolvedValue(asking)
    emailDomainList.mockResolvedValue(read)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
