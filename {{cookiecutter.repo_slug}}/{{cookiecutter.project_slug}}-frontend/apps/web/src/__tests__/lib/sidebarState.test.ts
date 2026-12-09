import { sidebarOpenHere } from '@/lib/sidebarState'

import { describe, expect, it, vi } from 'vitest'

const cookie = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => cookie(name) }) }))

describe('sidebarOpenHere', () => {
  it.each([
    [undefined, true],
    [{ value: 'true' }, true],
    [{ value: 'false' }, false],
  ])('reads the sidebar cookie %j as open: %s', async (stored, open) => {
    cookie.mockReturnValue(stored)

    expect(await sidebarOpenHere()).toBe(open)
    expect(cookie).toHaveBeenCalledWith('sidebar_state')
  })
})
