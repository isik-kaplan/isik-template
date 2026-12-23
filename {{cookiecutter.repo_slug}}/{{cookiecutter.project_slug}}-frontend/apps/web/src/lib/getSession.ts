import { headers } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'

import { languages } from '@/i18n/config'
import type { Language } from '@/i18n/config'

import { AuthApi, pendingMfaTypes } from '@{{ cookiecutter.repo_slug }}/auth-api'

import type { Session } from './SessionContext'
import { createApi } from './apiClients'
import { siblingOrigin } from './hosts'
import { fetchOrigin } from './requestOrigin'
import { resolveLanguage } from './resolveLanguage'
import { visitorFetch } from './visitor'
import { createSessionGuards } from '@isikk/core/next/session'

type SessionState = {
  session: Session
{%- if cookiecutter.social_login != "excluded" %}
  pendingProviderSignup: boolean
{%- endif %}
  // Non-null while a login still owes its second factor: the factors it can be answered with.
  pendingMfaTypes: string[] | null
  language: Language
  // Of the languages this build ships, the ones people may see and pick here.
  offeredLanguages: Language[]
}

/** What the API offers, of what this build ships; every one when it cannot be asked, as before there was a choice. */
async function fetchOfferedLanguages(apiOrigin: string, baseFetch: typeof fetch): Promise<Language[]> {
  const answer = await createApi(apiOrigin, { baseFetch })
    .languages()
    .catch(() => undefined)
  // An answer with no list, as from a backend before this one, offers every one too.
  const offered = languages.filter((code) => answer?.data?.offered?.includes(code))
  return offered.length ? offered : [...languages]
}

async function fetchSessionState(): Promise<SessionState> {
  const requestHeaders = await headers()
  const authOrigin = siblingOrigin(fetchOrigin(requestHeaders), 'auth')
  const authApi = new AuthApi(authOrigin, {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })
  const acceptLanguageHeader = requestHeaders.get('accept-language')
  // Asked beside the session, not before it: every page load waits on both.
  const offered = fetchOfferedLanguages(siblingOrigin(fetchOrigin(requestHeaders), 'api'), visitorFetch(requestHeaders))
  try {
    const { data, error } = await authApi.session()
    const offeredLanguages = await offered
    const language = (saved?: string | null) => resolveLanguage(saved, acceptLanguageHeader, offeredLanguages)
    if (data) {
      return {
        session: { user: data.data.user },
{%- if cookiecutter.social_login != "excluded" %}
        pendingProviderSignup: false,
{%- endif %}
        pendingMfaTypes: null,
        language: language(data.data.user.language),
        offeredLanguages,
      }
    }
{%- if cookiecutter.social_login != "excluded" %}
    // A first-ever social login, with SOCIALACCOUNT_AUTO_SIGNUP off.
    const pendingProviderSignup = error?.data?.flows?.some((flow) => flow.id === 'provider_signup') ?? false
{%- endif %}
    return {
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup,
{%- endif %}
      pendingMfaTypes: pendingMfaTypes(error),
      language: language(),
      offeredLanguages,
    }
  } catch (thrown) {
    unstable_rethrow(thrown)
    const offeredLanguages = await offered
    // Not "not logged in", but failing the root layout would take down every page.
    return {
      session: null,
{%- if cookiecutter.social_login != "excluded" %}
      pendingProviderSignup: false,
{%- endif %}
      pendingMfaTypes: null,
      language: resolveLanguage(null, acceptLanguageHeader, offeredLanguages),
      offeredLanguages,
    }
  }
}

// The guards' cache() dedupes within one request and no longer: the X-Session-Cleared logout needs a
// backend hit on every page load.
const guards = createSessionGuards<NonNullable<Session>, SessionState>(fetchSessionState, {
  loginPath: '/auth/login',
  sessionOf: (state) => state.session,
{%- if cookiecutter.social_login != "excluded" %}
  redirectFor: (state) => (state.pendingProviderSignup ? '/auth/complete-signup' : null),
{%- endif %}
})

export const { requireSession, getState: getSessionState } = guards
export const redirectIfAuthenticated = guards.redirectIfPresent

export async function getSession(): Promise<Session> {
  return (await getSessionState()).session
}

export async function getLanguage(): Promise<Language> {
  return (await getSessionState()).language
}
