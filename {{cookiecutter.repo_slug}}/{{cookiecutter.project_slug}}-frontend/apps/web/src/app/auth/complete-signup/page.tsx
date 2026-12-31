import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { AuthCard } from '@/components/app-auth/AuthCard'
import { CompleteSignupForm } from '@/components/app-auth/CompleteSignupForm'
{%- if cookiecutter.legal_documents != "excluded" %}
import { LegalConsentNotice } from '@/components/app-legal/LegalConsentNotice'
{%- endif %}

import { sUseTranslation } from '@/i18n'
import { siblingOrigin } from '@/lib/hosts'
{%- if cookiecutter.invitations != "excluded" %}
import { invitedAs } from '@/lib/invited'
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}
import { fetchOrigin } from '@/lib/requestOrigin'
import { minimumAge, passwordMinLength } from '@/lib/signupOpen'
import { visitorFetch } from '@/lib/visitor'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

// After a first-ever social signup. Under auth/, not profile/: profile/layout.tsx requires a session,
// which looped with /auth/login's pending-signup check.
export default async function CompleteSignupPage() {
  const requestHeaders = await headers()
  const authOrigin = siblingOrigin(fetchOrigin(requestHeaders), 'auth')
  const authApi = new AuthApi(authOrigin, {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })

  // No pending signup: nothing to finish.
  const { data } = await authApi.pendingProviderSignup()
  if (!data) redirect('/auth/login')
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:completeSignupTitle')}>
      <CompleteSignupForm
{%- if cookiecutter.invitations != "excluded" %}
        // An invitation may name another of the addresses the provider lists.
        email={(await invitedAs())?.email ?? data.data.user.email}
{%- else %}
        email={data.data.user.email}
{%- endif %}
        suggestedUsername={data.data.user.username}
        minLength={await passwordMinLength()}
        minimumAge={await minimumAge()}
      />
{%- if cookiecutter.legal_documents != "excluded" %}
      <LegalConsentNotice documents={await legalDocuments()} />
{%- endif %}
    </AuthCard>
  )
}
