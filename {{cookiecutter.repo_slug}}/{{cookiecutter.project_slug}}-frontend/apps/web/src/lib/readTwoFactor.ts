import { headers } from 'next/headers'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { siblingOrigin } from './hosts'
import { REAUTHENTICATION_REQUIRED_HEADER, provePath } from './reauthentication'
import { fetchOrigin } from './requestOrigin'
import { SECOND_FACTOR_SETUP_PATH, secondFactorGated } from './secondFactor'
import { serverApi } from './serverApi'
import { visitorFetch } from './visitor'
import { detailOf } from '@isikk/core/allauth'

/** A person's second factors, read on the server: what they hold, what setting one up needs, and what is asked of them. */
export async function readTwoFactor() {
  const requestHeaders = await headers()
  const authOrigin = siblingOrigin(fetchOrigin(requestHeaders), 'auth')
  const authApi = new AuthApi(authOrigin, {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })
  // Read here: allauth rotates the secret on every status call, voiding a QR code on screen. `me` is one of the few
  // reads the second-factor gate lets through, so this page opens for whoever it turns away.
  const [totp, { data: listed }, { data: me }] = await Promise.all([
    authApi.totpStatus(),
    authApi.authenticators(),
    (await serverApi()).me(),
  ])
  // Not the recovery-codes endpoint: reading it spends the one viewing MFA_RECOVERY_CODES_SHOW_ONCE allows.
  const authenticators = listed?.data ?? []
  const recoveryCodes = authenticators.find((authenticator) => authenticator.type === 'recovery_codes')
  const passkeys = authenticators
    .filter((authenticator) => authenticator.type === 'webauthn')
    .map((authenticator) => ({
      id: authenticator.id as number,
      name: authenticator.name as string,
      createdAt: authenticator.created_at,
    }))
  // Asked before a secret is handed out, so a proof never leads away from a scanned QR code.
  const needsProof = totp.response?.headers.get(REAUTHENTICATION_REQUIRED_HEADER) === '1'
  const setup = totp.error && 'meta' in totp.error ? totp.error.meta : undefined
  const factor = me?.second_factor

  return {
    totp: {
      active: Boolean(totp.data),
      secret: setup?.secret,
      totpUrl: setup?.totp_url,
      proveHref: needsProof ? provePath(SECOND_FACTOR_SETUP_PATH) : undefined,
      blockedReason: needsProof ? undefined : detailOf(totp.error),
    },
    recoveryCodes: recoveryCodes && {
      unused: recoveryCodes.unused_code_count as number,
      total: recoveryCodes.total_code_count as number,
    },
    passkeys,
    /** Who asks for a second factor and from which day ("YYYY-MM-DD", null once it is due); null while nobody does. */
    requirement: factor?.required ? { bySetting: factor.reason === 'setting', from: factor.required_from } : null,
    /** Turned away from everything else until one is set up. */
    gated: factor !== undefined && secondFactorGated(factor),
  }
}
