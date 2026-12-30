import { redirect } from 'next/navigation'

import { Api, type ApiOptions } from '@{{ cookiecutter.repo_slug }}/api'
import { AuthApi, type AuthApiOptions } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { AGE_PATH, AGE_REQUIRED_HEADER } from './age'
import { sayingWhatIsMissing } from './missingPermissions'
import { proveHere, requireArmedAct } from './pendingAct'
import { REAUTHENTICATION_REQUIRED_HEADER } from './reauthentication'
import { SECOND_FACTOR_REQUIRED_HEADER, SECOND_FACTOR_SETUP_PATH } from './secondFactor'
import { LOGIN_PATH, broadcastSessionCleared } from './sessionChannel'
import { nameFetchFailures } from '@isikk/core'

// Set only when the backend just cleared a dead session's cookie, never on an ordinary 403.
const SESSION_CLEARED_HEADER = 'X-Session-Cleared'

// Neither branch clears the cookie, so its presence alone never means "authenticated".
function autoLogoutFetch(rawFetch?: typeof fetch): typeof fetch {
  // Named inside: redirect() throws, and an outer wrapper would rename it a fetch failure. Without rawFetch it
  // looks the global fetch up per call, so a fake installed later is the one used.
  const baseFetch = nameFetchFailures(rawFetch)
  return async (input, init) => {
    const response = await baseFetch(input, init)
    // Never settles, so the caller shows no error before the page leaves.
    if (response.headers.has(REAUTHENTICATION_REQUIRED_HEADER) && typeof window !== 'undefined') {
      window.location.href = proveHere()
      return new Promise<Response>(() => {})
    }
    // Everything but the question is refused meanwhile: on its own page the refusal is the caller's.
    if (response.headers.has(AGE_REQUIRED_HEADER)) {
      if (typeof window === 'undefined') redirect(AGE_PATH)
      if (window.location.pathname !== AGE_PATH) {
        window.location.href = AGE_PATH
        return new Promise<Response>(() => {})
      }
    }
    // Everything but setting one up is refused meanwhile: on the setup page itself the refusal is the caller's.
    if (response.headers.has(SECOND_FACTOR_REQUIRED_HEADER)) {
      if (typeof window === 'undefined') redirect(SECOND_FACTOR_SETUP_PATH)
      if (window.location.pathname !== SECOND_FACTOR_SETUP_PATH) {
        window.location.href = SECOND_FACTOR_SETUP_PATH
        return new Promise<Response>(() => {})
      }
    }
    if (response.headers.has(SESSION_CLEARED_HEADER)) {
      if (typeof window === 'undefined') {
        redirect(LOGIN_PATH)
      } else {
        // A hard reload, not router.push: all client state is stale once the session is dead.
        broadcastSessionCleared()
        window.location.href = LOGIN_PATH
      }
    }
    return response
  }
}

export function createApi(baseUrl: string, options: ApiOptions = {}): Api {
  const baseFetch = sayingWhatIsMissing(autoLogoutFetch(options.baseFetch))
  return new Api(baseUrl, { gate: requireArmedAct, ...options, baseFetch })
}

export function createAuthApi(baseUrl: string, options: AuthApiOptions = {}): AuthApi {
  return new AuthApi(baseUrl, { gate: requireArmedAct, ...options, baseFetch: autoLogoutFetch(options.baseFetch) })
}
