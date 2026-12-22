import { headers } from 'next/headers'

import { cache } from 'react'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { siblingOrigin } from './hosts'
import { fetchOrigin } from './requestOrigin'
import { visitorFetch } from './visitor'

// One question per request, however many of its answers a page reads.
const authConfig = cache(async () => {
  const requestHeaders = await headers()
  const authApi = new AuthApi(siblingOrigin(fetchOrigin(requestHeaders), 'auth'), {
    baseFetch: visitorFetch(requestHeaders),
  })
  return authApi.config().then(
    ({ data }) => data,
    () => undefined
  )
})

/**
 * allauth's own answer, so the admin's Settings are the one switch. An unanswered question
 * counts as open: allauth still refuses a signup it is closed to.
 */
export async function signupOpen(): Promise<boolean> {
  return (await authConfig())?.data.account.is_open_for_signup ?? true
}

/** Whether a passkey alone signs in, as allauth says. Unanswered counts as off: offered then, it might only be refused. */
export async function passkeySignIn(): Promise<boolean> {
  return (await authConfig())?.data.mfa?.passkey_login_enabled ?? false
}
