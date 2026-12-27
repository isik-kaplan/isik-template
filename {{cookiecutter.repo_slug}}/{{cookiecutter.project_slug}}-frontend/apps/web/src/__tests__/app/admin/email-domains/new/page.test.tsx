import NewEmailDomainListPage from '@/app/admin/email-domains/new/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/EmailDomainListForm', () => ({ EmailDomainListForm: () => <p>a new one</p> }))
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))

describe('NewEmailDomainListPage', () => {
  it('offers a new label to whoever changes the site settings, and the way back', async () => {
    me.mockResolvedValue({ data: { is_superuser: false, permissions: ['users:manage:site_settings'] } })

    render(await NewEmailDomainListPage())

    expect(screen.getByRole('heading').textContent).toBe('New list')
    expect(screen.getByText('a new one')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to email domains' }).getAttribute('href')).toBe('/email-domains')
  })

  it.each([{ data: undefined }, { data: { is_staff: true, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who may not',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(NewEmailDomainListPage()).rejects.toThrow('NEXT_NOT_FOUND')
    }
  )
})
