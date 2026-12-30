import { headers } from 'next/headers'

import { PhoneSection } from '@/components/app-auth/PhoneSection'

import { siblingOrigin } from '@/lib/hosts'
import { fetchOrigin } from '@/lib/requestOrigin'
import { textsGoToLog } from '@/lib/signupOpen'
import { visitorFetch } from '@/lib/visitor'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

export default async function ProfilePhonePage() {
  // Gating already happened one level up, in profile/layout.tsx.
  const requestHeaders = await headers()
  const authOrigin = siblingOrigin(fetchOrigin(requestHeaders), 'auth')
  const authApi = new AuthApi(authOrigin, {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })
  const { data } = await authApi.phone()

  const numbers = data?.data ?? []

  return (
    <PhoneSection
      initialPhone={numbers.find(({ pending }) => !pending) ?? null}
      initialPending={numbers.find(({ pending }) => pending)?.phone ?? null}
      toLog={await textsGoToLog()}
    />
  )
}
