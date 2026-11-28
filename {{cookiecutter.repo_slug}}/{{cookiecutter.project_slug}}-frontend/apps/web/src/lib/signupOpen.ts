import { headers } from 'next/headers'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { siblingOrigin } from './hosts'
import { requestOrigin } from './requestOrigin'
import { visitorFetch } from './visitor'

/**
 * allauth's own answer, so the backend's ACCOUNTS__SIGNUP_OPEN is the one switch. An unanswered question
 * counts as open: allauth still refuses a signup it is closed to.
 */
export async function signupOpen(): Promise<boolean> {
  const requestHeaders = await headers()
  const authApi = new AuthApi(siblingOrigin(requestOrigin(requestHeaders), 'auth'), {
    baseFetch: visitorFetch(requestHeaders),
  })
  const answer = await authApi.config().then(
    ({ data }) => data,
    () => undefined
  )
  return answer?.data.account.is_open_for_signup ?? true
}
