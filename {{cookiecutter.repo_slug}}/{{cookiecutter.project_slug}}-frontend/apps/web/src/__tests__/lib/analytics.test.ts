import { analytics } from '@/lib/analytics'

import { afterEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ ANALYTICS: { TOOL: 'none', SITE: '', HOST: '' } }))
vi.mock('@/config/public', () => ({ CONFIG }))

afterEach(() => {
  CONFIG.ANALYTICS = { TOOL: 'none', SITE: '', HOST: '' }
})

describe('analytics', () => {
  it.each([
    ['none', 'example.test'],
    ['plausible', ''],
    ['umami', ''],
    ['google', ''],
  ])('is nothing for %s with the site "%s"', (TOOL, SITE) => {
    CONFIG.ANALYTICS = { TOOL, SITE, HOST: 'https://stats.example.test' }

    expect(analytics()).toBeNull()
  })

  it.each([
    ['plausible', '', 'https://plausible.io'],
    ['umami', '', 'https://gateway.umami.is'],
    ['google', '', 'https://www.googletagmanager.com'],
    ['plausible', 'https://stats.example.test//', 'https://stats.example.test'],
    ['umami', 'https://example.test/umami', 'https://example.test/umami'],
    // Google's script comes from Google whatever is set for the others.
    ['google', 'https://stats.example.test', 'https://www.googletagmanager.com'],
  ])('is %s at its own host for HOST "%s"', (TOOL, HOST, host) => {
    CONFIG.ANALYTICS = { TOOL, SITE: 'site-1', HOST }

    expect(analytics()).toEqual({ tool: TOOL, site: 'site-1', host })
  })
})
