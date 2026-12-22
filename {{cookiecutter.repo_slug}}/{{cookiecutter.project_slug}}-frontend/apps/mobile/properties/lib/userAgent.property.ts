import { formatUserAgent } from '@/lib/formatUserAgent'

import fc from 'fast-check'

describe('a user agent', () => {
  it('keeps the string it was given, trimmed', () => {
    fc.assert(fc.property(fc.string(), (agent) => expect(formatUserAgent(agent).raw).toBe(agent.trim())))
  })

  const BROWSERS = [
    ['Edg/120', 'Edge'],
    ['OPR/100', 'Opera'],
    ['Chrome/120', 'Chrome'],
    ['CriOS/120', 'Chrome'],
    ['Firefox/120', 'Firefox'],
    ['FxiOS/120', 'Firefox'],
    ['Safari/605', 'Safari'],
    ['curl/8', 'curl'],
  ] as const
  const PLATFORMS = [
    ['Windows NT 10.0', 'Windows'],
    ['iPhone', 'iOS'],
    ['Android 14', 'Android'],
    ['CrOS x86', 'ChromeOS'],
    ['Mac OS X 14', 'macOS'],
    ['Linux x86_64', 'Linux'],
  ] as const

  it('is named for its browser on its platform, for every pair the tables hold', () => {
    for (const [browserToken, browser] of BROWSERS) {
      for (const [platformToken, platform] of PLATFORMS) {
        expect(formatUserAgent(`Mozilla/5.0 (${platformToken}) ${browserToken}`).name).toBe(`${browser} on ${platform}`)
      }
      expect(formatUserAgent(browserToken).name).toBe(browser)
    }
    for (const [platformToken, platform] of PLATFORMS) expect(formatUserAgent(platformToken).name).toBe(platform)
  })

  it('is shown as itself, cut to fit a row, when nothing is recognized', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{1,80}$/), (agent) => {
        fc.pre(!/curl|linux|android|safari|firefox|chrome|opera|edg|windows|iphone|ipad|ipod/i.test(agent))
        expect(formatUserAgent(agent).name).toBe(agent.length > 40 ? `${agent.slice(0, 40)}…` : agent)
      })
    )
  })

  it('is cut to fit a row when it is long and unrecognized', () => {
    fc.assert(
      fc.property(fc.integer({ min: 41, max: 120 }), (length) => {
        expect(formatUserAgent('x'.repeat(length)).name).toBe(`${'x'.repeat(40)}…`)
      })
    )
  })

  it('has no name when it is blank', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^\s*$/), (agent) =>
        expect(formatUserAgent(agent)).toEqual({ name: null, raw: '' })
      )
    )
  })
})
