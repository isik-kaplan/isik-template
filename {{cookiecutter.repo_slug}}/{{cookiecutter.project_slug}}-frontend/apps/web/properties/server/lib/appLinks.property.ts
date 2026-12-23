import { GET as appleGET } from '@/app/.well-known/apple-app-site-association/route'
import { GET as androidGET } from '@/app/.well-known/assetlinks.json/route'
import { LINKED_PATHS } from '@/lib/appLinks'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const links = vi.hoisted(() => ({ APPLE_TEAM_ID: '', ANDROID_CERT_SHA256: '' }))
vi.mock('@/config/server', () => ({ serverConfig: () => ({ APP_LINKS: links }) }))

const fingerprint = fc.stringMatching(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
const padding = fc.constantFrom('', ' ', '  ')

describe("the mobile app's link proofs", () => {
  // Both answers, whatever the draws.
  test.prop([fc.option(fc.stringMatching(/^[A-Z0-9]{10}$/), { nil: '' })], { examples: [[''], ['ABCDE12345']] })(
    "Apple's names the app by its team for the emailed links, and is served only once the team is set",
    async (team) => {
      links.APPLE_TEAM_ID = team

      const answer = appleGET()

      expect(answer.status).toBe(team ? 200 : 404)
      if (team) {
        expect(await answer.json()).toEqual({
          applinks: {
            details: [
              {
                appIDs: [`${team}.{{ cookiecutter.app_id }}`],
                components: LINKED_PATHS.map((path) => ({ '/': `${path}/*` })),
              },
            ],
          },
          webcredentials: { apps: [`${team}.{{ cookiecutter.app_id }}`] },
        })
      }
    }
  )

  test.prop([fc.array(fc.tuple(fc.option(fingerprint, { nil: '' }), padding), { maxLength: 4 })], { examples: [[[]]] })(
    "Android's names every certificate given, however spaced or left empty, and is served once there is one",
    async (entries) => {
      links.ANDROID_CERT_SHA256 = entries.map(([each, space]) => `${space}${each}${space}`).join(',')
      const given = entries.map(([each]) => each).filter(Boolean)

      const answer = androidGET()

      expect(answer.status).toBe(given.length ? 200 : 404)
      if (given.length) {
        expect(await answer.json()).toEqual([
          {
            relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
            target: {
              namespace: 'android_app',
              package_name: '{{ cookiecutter.app_id }}',
              sha256_cert_fingerprints: given,
            },
          },
        ])
      }
    }
  )
})
