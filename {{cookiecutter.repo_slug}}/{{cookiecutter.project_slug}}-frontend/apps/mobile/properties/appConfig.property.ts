import { LINKED_PATHS, withAppLinks } from '@/app.config'

import fc from 'fast-check'

const name = fc.stringMatching(/^[a-z][a-z0-9-]{0,10}(\.[a-z][a-z0-9-]{0,10}){1,2}$/)
const proof = fc.option(fc.stringMatching(/^[A-Z0-9:]{2,20}$/), { nil: undefined })
const PLATFORMS = { ios: { bundleIdentifier: 'app.id' }, android: { package: 'app.id' } }

describe('the links a build claims', () => {
  it("claims the website's emailed links on each platform whose proof is set, and nothing else", () => {
    fc.assert(
      fc.property(
        fc.option(fc.record({ site: name, port: fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined }) }), {
          nil: undefined,
        }),
        proof,
        proof,
        (origin, appleTeamId, androidCertSha256) => {
          const authOrigin = origin && `https://auth.${origin.site}${origin.port ? `:${origin.port}` : ''}`
          const { ios, android } = withAppLinks(PLATFORMS, { authOrigin, appleTeamId, androidCertSha256 })
          const claims = (set: string | undefined) => Boolean(origin && set)

          expect(ios).toEqual(
            claims(appleTeamId)
              ? { ...PLATFORMS.ios, associatedDomains: [`applinks:${origin?.site}`, `webcredentials:${origin?.site}`] }
              : PLATFORMS.ios
          )
          expect(android).toEqual(
            claims(androidCertSha256)
              ? {
                  ...PLATFORMS.android,
                  intentFilters: [
                    {
                      action: 'VIEW',
                      autoVerify: true,
                      data: LINKED_PATHS.map((pathPrefix) => ({ scheme: 'https', host: origin?.site, pathPrefix })),
                      category: ['BROWSABLE', 'DEFAULT'],
                    },
                  ],
                }
              : PLATFORMS.android
          )
        }
      )
    )
  })
})
