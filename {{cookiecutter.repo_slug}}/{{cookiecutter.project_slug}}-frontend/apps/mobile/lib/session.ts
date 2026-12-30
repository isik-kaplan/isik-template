import { AppAuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { deviceTimeZone } from './age'
import { authOrigin } from './config'
{%- if cookiecutter.invitations != "excluded" %}
import { INVITATION_HEADER, carriedInvitation } from './invitation'
{%- endif %}
import { askToProve } from './proving'
import { router } from 'expo-router'
import * as SecureStore from 'expo-secure-store'

const TOKEN_KEY = 'session_token'

// The backend's "prove it is you, then retry" refusal.
export const REAUTHENTICATION_REQUIRED_HEADER = 'X-Reauthentication-Required'

// A person who must have a second factor and has none: every gated call answers with this until they enroll.
export const SECOND_FACTOR_REQUIRED_HEADER = 'X-Second-Factor-Required'
export const SECOND_FACTOR_ROUTE = '/profile/two-factor'

// Somebody whose account waits for their birth date: every gated call answers with this until they give it.
export const AGE_REQUIRED_HEADER = 'X-Age-Required'

let atSecondFactorSetup = false
/** The setup screen says while it is open, so its own refused side calls don't send it to itself again. */
export function markSecondFactorSetup(open: boolean): void {
  atSecondFactorSetup = open
}

/** The status a request that never reached the server answers with: see answered. */
export const UNREACHABLE_STATUS = 503

/**
 * A request that never reached the server comes back as a 503, so each screen's own no-answer path runs instead of
 * an unhandled rejection. An abort is the caller's own doing, and is left to throw.
 */
export async function answered(request: () => Promise<Response>): Promise<Response> {
  try {
    return await request()
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    return new Response(JSON.stringify({ unreachable: true }), {
      status: UNREACHABLE_STATUS,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

async function reauthenticatingFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
{%- if cookiecutter.invitations != "excluded" %}
  const invitation = await carriedInvitation()
  if (invitation) {
    const headers = new Headers(init?.headers)
    headers.set(INVITATION_HEADER, invitation)
    init = { ...init, headers }
  }
{%- endif %}
  // A request is read once sent: the copy is for sending it again.
  const again = input instanceof Request ? input.clone() : input
  let response = await answered(() => fetch(input, init))
  // Once: an act refused again after a proof says so where it was asked for.
  if (response.headers.has(REAUTHENTICATION_REQUIRED_HEADER) && (await askToProve()))
    response = await answered(() => fetch(again, init))
  if (response.headers.has(AGE_REQUIRED_HEADER)) router.replace('/age')
  if (response.headers.has(SECOND_FACTOR_REQUIRED_HEADER) && !atSecondFactorSetup) router.replace(SECOND_FACTOR_ROUTE)
  return response
}

const SESSION_TOKEN_HEADER = 'X-Session-Token'

{%- if cookiecutter.profile_photo != "excluded" or cookiecutter.data_export != "excluded" or cookiecutter.offline != "excluded" %}

/** What a request made outside signedInFetch, {% if cookiecutter.profile_photo != "excluded" %}as an image's is{% elif cookiecutter.data_export != "excluded" %}as a file's is{% else %}as a sync's is{% endif %}, carries to be this person's. */
export async function sessionHeaders(): Promise<Record<string, string>> {
  const token = await SecureStore.getItemAsync(TOKEN_KEY)
  return token ? { [SESSION_TOKEN_HEADER]: token } : {}
}
{%- endif %}

/** The backend's own API takes the session token allauth's app API gives out, in the same header. */
export async function signedInFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers)
  const token = await SecureStore.getItemAsync(TOKEN_KEY)
  if (token) {
    headers.set(SESSION_TOKEN_HEADER, token)
    // For the times in the mail they are sent.
    headers.set('X-Time-Zone', deviceTimeZone())
  }
  return reauthenticatingFetch(input, { ...init, headers })
}

/** Whether this phone holds a session token: what counts as signed in while the server can't be asked. */
export async function holdsSession(): Promise<boolean> {
  return Boolean(await SecureStore.getItemAsync(TOKEN_KEY))
}

/** expo-secure-store, not AsyncStorage, because it is encrypted. */
export function createAuthApi(baseUrl: string): AppAuthApi {
  return new AppAuthApi(baseUrl, {
    getToken: () => SecureStore.getItemAsync(TOKEN_KEY),
    setToken: (token) => (token ? SecureStore.setItemAsync(TOKEN_KEY, token) : SecureStore.deleteItemAsync(TOKEN_KEY)),
    baseFetch: reauthenticatingFetch,
  })
}

// Lazy, so a missing EXPO_PUBLIC_AUTH_ORIGIN throws on first use rather than at import.
let instance: AppAuthApi | undefined
export function getAuthApi(): AppAuthApi {
  if (!instance) instance = createAuthApi(authOrigin())
  return instance
}
