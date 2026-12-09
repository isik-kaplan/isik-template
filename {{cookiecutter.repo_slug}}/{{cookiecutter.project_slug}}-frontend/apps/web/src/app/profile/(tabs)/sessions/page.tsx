import { headers } from 'next/headers'

import { SessionsList } from '@/components/app-auth/SessionsList'
{%- if cookiecutter.impersonation != "excluded" %}
import { SupportSessionsList } from '@/components/app-auth/SupportSessionsList'
{%- endif %}

import { siblingOrigin } from '@/lib/hosts'
import { fetchOrigin } from '@/lib/requestOrigin'
{%- if cookiecutter.impersonation != "excluded" %}
import { serverApi } from '@/lib/serverApi'
{%- endif %}
import { visitorFetch } from '@/lib/visitor'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

export default async function ProfileSessionsPage() {
  // Gating already happened one level up, in profile/layout.tsx.
  const requestHeaders = await headers()
  const authOrigin = siblingOrigin(fetchOrigin(requestHeaders), 'auth')
  const authApi = new AuthApi(authOrigin, {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })
{%- if cookiecutter.impersonation != "excluded" %}
  const [{ data }, { data: support }] = await Promise.all([authApi.sessions(), (await serverApi()).supportSessions()])
  const supportSessions = support ?? []
  // The sessions support is signed in as them in, marked in the list with who.
  const supportBy = Object.fromEntries(
    supportSessions.flatMap((session) =>
      session.session === null ? [] : [[session.session, session.impersonator_label]]
    )
  )

  return (
    <>
      <SessionsList initialSessions={data?.data ?? []} supportBy={supportBy} />
      {supportSessions.length > 0 && <SupportSessionsList sessions={supportSessions} />}
    </>
  )
{%- else %}
  const { data } = await authApi.sessions()

  return <SessionsList initialSessions={data?.data ?? []} />
{%- endif %}
}
