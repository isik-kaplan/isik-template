import { SHELL_ROOTS, inTheShell, wearsTheShellsLook } from '@/lib/shellSurface'

import { describe, expect, it } from 'vitest'

describe('inTheShell', () => {
  it.each([...SHELL_ROOTS, '/profile/details', '/applications/new', '/webhooks/'])('is true for %s', (path) => {
    expect(inTheShell(path)).toBe(true)
  })

  it.each(['/', '/profilex', '/docs/legal', '/auth/login', '/applicationsx/1'])('is false for %s', (path) => {
    expect(inTheShell(path)).toBe(false)
  })
})

describe('wearsTheShellsLook', () => {
  it.each(['/profile/details', '/docs/storage', '/docs/legal/privacy-policy'])('is true for %s', (path) => {
    expect(wearsTheShellsLook(path)).toBe(true)
  })

  it.each(['/', '/docsx/storage', '/auth/login'])('is false for %s', (path) => {
    expect(wearsTheShellsLook(path)).toBe(false)
  })
})
