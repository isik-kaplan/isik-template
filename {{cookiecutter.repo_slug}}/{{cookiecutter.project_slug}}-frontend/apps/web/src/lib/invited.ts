import { headers } from 'next/headers'

import { AuthApi, type AwaitedCode } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { invitationsAreOn } from './access'
import { siblingOrigin } from './hosts'
import { fetchOrigin } from './requestOrigin'
import { serverApi } from './serverApi'
import { visitorFetch } from './visitor'

/** The one address the invitation this visitor accepted lets sign up, and who sent it. */
export async function invitedAs(): Promise<AwaitedCode | undefined> {
  if (!invitationsAreOn()) return undefined
  const { data } = await (await serverApi()).carriedInvitation()
  return data?.email ? { email: data.email, invited_by: data.invited_by } : undefined
}

/** Whose mailed code this visitor's sign-in waits for. Asked even with invitations off, which ends no such wait. */
export async function awaitedCode(): Promise<AwaitedCode | undefined> {
  const requestHeaders = await headers()
  const authApi = new AuthApi(siblingOrigin(fetchOrigin(requestHeaders), 'auth'), {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })
  const { data } = await authApi.awaitedEmailCode()
  return data?.data
}
