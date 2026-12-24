import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { AuthCard } from '@/components/app-auth/AuthCard'
import { AutoFormButton } from '@/components/app-auth/AutoFormButton'
import { ConsentSignOut } from '@/components/app-auth/ConsentSignOut'

import { sUseTranslation } from '@/i18n'
import { OAUTH_AUTHORIZE_PATH } from '@/lib/afterSignIn'
import { requireSession } from '@/lib/getSession'
import { siblingOrigin } from '@/lib/hosts'
import { describedScopes, scopeLabel } from '@/lib/oauthScopes'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

// What the backend's consent form takes back, each echoed unchanged.
const CONSENT_FIELDS = [
  'client_id',
  'redirect_uri',
  'response_type',
  'scope',
  'state',
  'nonce',
  'code_challenge',
  'code_challenge_method',
  'claims',
  'resource',
] as const

type ConsentParams = Partial<Record<(typeof CONSENT_FIELDS)[number], string | string[]>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/** The consent question. The answer is a real form post to the authorize endpoint, which decides. */
export default async function OAuthAuthorizePage({ searchParams }: { searchParams: Promise<ConsentParams> }) {
  const params = await searchParams
  const fields: Record<string, string> = {}
  for (const name of CONSENT_FIELDS) {
    const value = first(params[name])
    if (value) fields[name] = value
  }
  if (!fields.client_id) notFound()
  const action = `${siblingOrigin(requestOrigin(await headers()), 'auth')}${OAUTH_AUTHORIZE_PATH}`
  // DOT reads any value of `allow` as yes and its absence as no.
  const allowed = { ...fields, allow: 'Authorize' }
  // Where whoever signs in next is asked the same question again.
  const authorizeUrl = `${action}?${new URLSearchParams(fields).toString()}`
  const session = await requireSession(`/auth/login?next=${encodeURIComponent(authorizeUrl)}`)

  // Who asks and what a permission means come from the server: anybody can write this page's address.
  const api = await serverApi()
  const { data: asking } = await api.consentApplication(fields.client_id)
  if (!asking) notFound()
  const application = asking.name
  const scopes = (fields.scope ?? '').split(' ').filter(Boolean)
  const described = describedScopes((await api.delegatableScopes()).data)
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard
      title={t('auth:oauthConsentTitle', { application })}
      description={t('auth:oauthConsentIntro', { application, project: brand.name })}
    >
      {asking.description && <p className="text-sm">{asking.description}</p>}
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
        {scopes.map((scope) => (
          <li key={scope}>{scopeLabel(scope, t, described)}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        <AutoFormButton action={action} payload={allowed}>
          {t('auth:oauthConsentAllow')}
        </AutoFormButton>
        <AutoFormButton variant="outline" action={action} payload={fields}>
          {t('auth:oauthConsentDeny')}
        </AutoFormButton>
      </div>
      <p className="text-center text-sm text-muted-foreground">{t('auth:oauthConsentFootnote')}</p>
      <ConsentSignOut name={session.user.display} authorizeUrl={authorizeUrl} />
    </AuthCard>
  )
}
