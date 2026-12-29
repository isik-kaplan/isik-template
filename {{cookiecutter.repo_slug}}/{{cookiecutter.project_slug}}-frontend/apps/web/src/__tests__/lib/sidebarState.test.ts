import { sidebarFoldedHere, sidebarOpenHere } from '@/lib/sidebarState'

import { describe, expect, it, vi } from 'vitest'

const cookie = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => cookie(name) }) }))

describe('the sidebar as somebody left it', () => {
  it.each([
    [undefined, [true, []]],
    [{ value: 'true' }, [true, []]],
    [{ value: 'false' }, [false, []]],
    [{ value: 'true,Account,Developer' }, [true, ['Account', 'Developer']]],
  ])('reads the sidebar cookie %j as %j', async (stored, left) => {
    cookie.mockReturnValue(stored)

    expect([await sidebarOpenHere(), await sidebarFoldedHere()]).toEqual(left)
    expect(cookie).toHaveBeenCalledWith('sidebar_state')
  })
})
