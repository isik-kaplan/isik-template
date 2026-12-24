import { LINKED_PATHS, storeAgeEntitlements, withAppLinks } from '@/app.config'

const PLATFORMS = { ios: { bundleIdentifier: 'app.id' }, android: { package: 'app.id' } }
const ORIGIN = 'https://auth.example.test'

describe('withAppLinks', () => {
  it('claims nothing when neither proof is served', () => {
    expect(withAppLinks(PLATFORMS, { authOrigin: ORIGIN })).toEqual(PLATFORMS)
  })

  it('claims nothing without an auth origin to find the website by, whatever proofs are set', () => {
    expect(withAppLinks(PLATFORMS, { appleTeamId: 'TEAM', androidCertSha256: 'AA:BB' })).toEqual(PLATFORMS)
  })

  it("claims the website's links on iOS once the Apple team is set, keeping the rest", () => {
    const { ios, android } = withAppLinks(PLATFORMS, { authOrigin: ORIGIN, appleTeamId: 'TEAM' })

    expect(ios).toEqual({
      bundleIdentifier: 'app.id',
      associatedDomains: ['applinks:example.test', 'webcredentials:example.test'],
    })
    expect(android).toEqual(PLATFORMS.android)
  })

  it('claims each linked path of the website on Android once a certificate is set, verified', () => {
    const { ios, android } = withAppLinks(PLATFORMS, { authOrigin: ORIGIN, androidCertSha256: 'AA:BB' })

    expect(ios).toEqual(PLATFORMS.ios)
    expect(android).toEqual({
      package: 'app.id',
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: LINKED_PATHS.map((pathPrefix) => ({ scheme: 'https', host: 'example.test', pathPrefix })),
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    })
  })

  it('names the emailed links, and claims the website by its name alone, whatever port the app reaches it on', () => {
    expect(LINKED_PATHS).toEqual(expect.arrayContaining(['/auth/password-reset', '/auth/verify-email']))
    const { ios } = withAppLinks(PLATFORMS, { authOrigin: 'https://auth.example.test:8443', appleTeamId: 'T' })

    expect(ios.associatedDomains).toEqual(['applinks:example.test', 'webcredentials:example.test'])
  })
})

describe('storeAgeEntitlements', () => {
  it('claims the capability only for a build that may ask the store', () => {
    expect(storeAgeEntitlements('off')).toEqual({})
    const claimed = { entitlements: { 'com.apple.developer.declared-age-range': true } }
    expect([storeAgeEntitlements('on'), storeAgeEntitlements('site')]).toEqual([claimed, claimed])
  })
})
