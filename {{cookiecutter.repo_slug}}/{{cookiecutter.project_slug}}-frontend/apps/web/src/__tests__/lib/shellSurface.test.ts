import { SHELL_ROOTS, inTheShell } from '@/lib/shellSurface'

import { describe, expect, it } from 'vitest'

describe('inTheShell', () => {
  it.each([...SHELL_ROOTS, '/profile/details', '/applications/new', '/webhooks/'])('is true for %s', (path) => {
    expect(inTheShell(path)).toBe(true)
  })

  it.each(['/', '/profilex', '/docs/legal', '/auth/login', '/applicationsx/1'])('is false for %s', (path) => {
    expect(inTheShell(path)).toBe(false)
  })
})
