import { ADMIN_PATHS, isAdminPath } from '@/lib/adminPaths'

import { describe, expect, it } from 'vitest'

describe('isAdminPath', () => {
  it.each(['/', ...ADMIN_PATHS, '/people/u1', '/settings/'])('is the admin for %s', (path) => {
    expect(isAdminPath(path)).toBe(true)
  })

  it.each(['/peoplex', '/profile', '/profile/people', '/auth/login'])('is not the admin for %s', (path) => {
    expect(isAdminPath(path)).toBe(false)
  })
})
