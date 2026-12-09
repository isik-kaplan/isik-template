import { impersonation } from '@/lib/impersonation'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const hint = vi.hoisted(() => ({ present: false }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (hint.present && name === 'impersonating' ? { value: '1' } : undefined),
  }),
}))
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))

describe('impersonation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hint.present = false
  })

  it('asks nothing without the hint', async () => {
    expect(await impersonation()).toBeNull()
    expect(me).not.toHaveBeenCalled()
  })

  it('names the person and who from support, when the API says support is signed in as them', async () => {
    hint.present = true
    me.mockResolvedValue({
      data: { first_name: 'Bob', last_name: '', username: 'bob', impersonated_by: { id: 'u1', label: 'Alice' } },
    })

    expect(await impersonation()).toEqual({ name: 'Bob', by: 'Alice' })
  })

  it('is null for a stale hint the session no longer backs, or an API that answered nothing', async () => {
    hint.present = true
    me.mockResolvedValue({ data: { first_name: 'Bob', impersonated_by: null } })
    expect(await impersonation()).toBeNull()

    me.mockResolvedValue({ data: undefined })
    expect(await impersonation()).toBeNull()
  })
})
