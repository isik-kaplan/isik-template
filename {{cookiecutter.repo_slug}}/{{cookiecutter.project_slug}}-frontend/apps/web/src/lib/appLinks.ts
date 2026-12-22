import { serverConfig } from '@/config/server'

// The mobile app's store id, from the cookiecutter app_id answer, as its app.config.ts.
const APP_ID = '{{ cookiecutter.app_id }}'

// The emailed links the mobile app opens in place of this site: its app.config.ts claims the same paths.
export const LINKED_PATHS = ['/auth/password-reset', '/auth/verify-email'{% if cookiecutter.invitations != "excluded" %}, '/auth/invitation'{% endif %}]

const json = (body: unknown) => Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } })
const none = () => new Response(null, { status: 404 })

/** Apple's proof that the app may open these paths, and use this site's passkeys. */
export function appleAppSiteAssociation(): Response {
  const team = serverConfig().APP_LINKS.APPLE_TEAM_ID
  if (!team) return none()
  const app = `${team}.${APP_ID}`
  return json({
    applinks: { details: [{ appIDs: [app], components: LINKED_PATHS.map((path) => ({ '/': `${path}/*` })) }] },
    webcredentials: { apps: [app] },
  })
}

/** Android's proof, for links and passkeys: one entry per signing certificate, comma-separated, as a store and a local build differ. */
export function assetLinks(): Response {
  const certificates = serverConfig()
    .APP_LINKS.ANDROID_CERT_SHA256.split(',')
    .map((each) => each.trim())
    .filter(Boolean)
  if (!certificates.length) return none()
  return json([
    {
      // The second lets the app use this site's passkeys.
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: certificates },
    },
  ])
}
