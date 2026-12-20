import ProfileDetailsPage from '@/app/profile/(tabs)/details/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The rows shown follow the generated requirement, so it is pinned to one that shows them all.
vi.mock('@/config/names', () => ({ nameRequirement: () => 'username_with_optional_full' }))
const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({ requireSession: () => requireSession(), getLanguage: async () => 'en' }))
const me = vi.fn()
const accountDeletion = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, accountDeletion }) }))
const AccountHistory = vi.fn((_props: object) => <p>history</p>)
vi.mock('@/components/app-auth/AccountHistory', () => ({ AccountHistory: (props: object) => AccountHistory(props) }))
const DeleteAccount = vi.fn((_props: object) => <p>delete</p>)
vi.mock('@/components/app-auth/DeleteAccount', () => ({ DeleteAccount: (props: object) => DeleteAccount(props) }))

const DELETION = { deletion_mode: 'erase', after_days: 14, self_deletion: true, store_subscription_renews: false }

const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('ProfileDetailsPage', () => {
  beforeEach(() => {
    requireSession.mockResolvedValue({ user: { id: 'u1', username: 'jane', email: 'jane@test.test' } })
    accountDeletion.mockResolvedValue({ data: DELETION })
  })

  it("renders the visitor's details from the API, and their history narrowed by the address bar", async () => {
    me.mockResolvedValue({
      data: { id: 'u1', username: 'jane', email: 'jane@test.test', first_name: 'Jane', last_name: 'Doe' },
    })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({ action: 'update' }) }))

    expect(valueOf('Username')).toBe('jane')
    expect(valueOf('First name')).toBe('Jane')
    expect(valueOf('Last name')).toBe('Doe')
    expect(screen.getByText('history')).toBeTruthy()
    expect(AccountHistory).toHaveBeenCalledWith({ userId: 'u1', asked: { action: 'update' } })
    expect(DeleteAccount).toHaveBeenCalledWith({ deletion: DELETION })
  })

  it('offers no deletion it could not describe', async () => {
    me.mockResolvedValue({ data: undefined })
    accountDeletion.mockResolvedValue({ data: undefined })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(screen.queryByText('delete')).toBeNull()
  })

  it('offers no deletion while people may not delete their own account', async () => {
    me.mockResolvedValue({ data: undefined })
    accountDeletion.mockResolvedValue({ data: { ...DELETION, self_deletion: false } })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(screen.queryByText('delete')).toBeNull()
  })

  it("falls back to the session's own details, names unset, when the API cannot answer", async () => {
    me.mockResolvedValue({ data: undefined })

    render(await ProfileDetailsPage({ searchParams: Promise.resolve({}) }))

    expect(valueOf('Username')).toBe('jane')
    expect(valueOf('Email')).toBe('jane@test.test')
    expect(valueOf('First name')).toBe('Not set')
    expect(valueOf('Last name')).toBe('Not set')
  })
})
