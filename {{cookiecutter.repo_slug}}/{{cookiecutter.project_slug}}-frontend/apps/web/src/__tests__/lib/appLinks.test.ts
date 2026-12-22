import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const PREFIX = '{{ cookiecutter.config_prefix }}_SERVER__APP_LINKS__'

async function served(path: 'apple-app-site-association' | 'assetlinks.json') {
  const route =
    path === 'apple-app-site-association'
      ? await import('@/app/.well-known/apple-app-site-association/route')
      : await import('@/app/.well-known/assetlinks.json/route')
  return route.GET()
}

describe("the mobile app's link proofs", () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllEnvs())

  it('serves neither while the app is unsigned, so the emailed links open this site', async () => {
    vi.stubEnv(`${PREFIX}APPLE_TEAM_ID`, undefined)
    vi.stubEnv(`${PREFIX}ANDROID_CERT_SHA256`, undefined)

    expect((await served('apple-app-site-association')).status).toBe(404)
    expect((await served('assetlinks.json')).status).toBe(404)
  })

  it("names the app by Apple's team and its store id, for the emailed links alone", async () => {
    vi.stubEnv(`${PREFIX}APPLE_TEAM_ID`, 'ABCDE12345')
    const { LINKED_PATHS } = await import('@/lib/appLinks')

    const answer = await served('apple-app-site-association')

    expect(answer.status).toBe(200)
    expect(answer.headers.get('Content-Type')).toContain('application/json')
    expect(answer.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(await answer.json()).toEqual({
      applinks: {
        details: [
          {
            appIDs: ['ABCDE12345.{{ cookiecutter.app_id }}'],
            components: LINKED_PATHS.map((path) => ({ '/': `${path}/*` })),
          },
        ],
      },
      webcredentials: { apps: ['ABCDE12345.{{ cookiecutter.app_id }}'] },
    })
    expect(LINKED_PATHS).toEqual(['/auth/password-reset', '/auth/verify-email'{% if cookiecutter.invitations != "excluded" %}, '/auth/invitation'{% endif %}])
  })

  it('names every Android signing certificate given, spaces and empty entries aside', async () => {
    vi.stubEnv(`${PREFIX}ANDROID_CERT_SHA256`, ' AA:BB , ,CC:DD')

    const answer = await served('assetlinks.json')

    expect(answer.status).toBe(200)
    expect(await answer.json()).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
        target: {
          namespace: 'android_app',
          package_name: '{{ cookiecutter.app_id }}',
          sha256_cert_fingerprints: ['AA:BB', 'CC:DD'],
        },
      },
    ])
  })

  it('serves no Android proof when the setting holds only separators', async () => {
    vi.stubEnv(`${PREFIX}ANDROID_CERT_SHA256`, ' , ')

    expect((await served('assetlinks.json')).status).toBe(404)
  })
})
