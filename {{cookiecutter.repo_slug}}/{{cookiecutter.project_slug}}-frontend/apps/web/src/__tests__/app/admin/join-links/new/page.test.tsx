import NewJoinLinkPage from '@/app/admin/join-links/new/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/config/public', () => ({ CONFIG: { INVITATIONS: { ENABLED: true } } }))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-invitations/JoinLinkForm', () => ({ JoinLinkForm: () => <p>join link form</p> }))
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))

describe('NewJoinLinkPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: true, permissions: [] } })
  })

  it('offers the form and the way back', async () => {
    render(await NewJoinLinkPage())

    expect(screen.getByRole('heading').textContent).toBe('New join link')
    expect(screen.getByTestId('description').textContent).toMatch(/^Anyone with the link/)
    expect(screen.getByText('join link form')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to join links' }).getAttribute('href')).toBe('/join-links')
  })

  it.each([{ data: undefined }, { data: { is_staff: true, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who may not make one',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(NewJoinLinkPage()).rejects.toThrow('NEXT_NOT_FOUND')
    }
  )
})
