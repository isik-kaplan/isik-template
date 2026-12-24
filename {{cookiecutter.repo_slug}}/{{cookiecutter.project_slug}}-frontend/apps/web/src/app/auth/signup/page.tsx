{% if cookiecutter.social_login == "excluded" -%}
import { notFound } from 'next/navigation'

import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'
import { SignupForm } from '@/components/app-auth/SignupForm'
{%- if cookiecutter.invitations != "excluded" %}
import { InvitedAsNotice } from '@/components/app-invitations/InvitedAsNotice'
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
import { LegalConsentNotice } from '@/components/app-legal/LegalConsentNotice'
{%- endif %}

import { sUseTranslation } from '@/i18n'
import { redirectIfAuthenticated } from '@/lib/getSession'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}
import { minimumAge, passwordMinLength, signupOpen } from '@/lib/signupOpen'

export default async function SignupPage() {
  await redirectIfAuthenticated()
  if (!(await signupOpen())) notFound()
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard
      title={t('auth:signupTitle')}
      footer={
        <p className="text-muted-foreground text-center text-sm">
          {t('auth:hasAccountLink')}
          <AuthCardFooterLink href="/auth/login">{t('auth:loginLink')}</AuthCardFooterLink>
        </p>
      }
    >
{%- if cookiecutter.invitations != "excluded" %}
      <InvitedAsNotice />
{%- endif %}
      <SignupForm minLength={await passwordMinLength()} minimumAge={await minimumAge()} />
{%- if cookiecutter.legal_documents != "excluded" %}
      <LegalConsentNotice documents={await legalDocuments()} />
{%- endif %}
    </AuthCard>
  )
}
{%- else -%}
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'
import { SignupForm } from '@/components/app-auth/SignupForm'
import { SocialLoginSection } from '@/components/app-auth/SocialLoginSection'
{%- if cookiecutter.invitations != "excluded" %}
import { InvitedAsNotice } from '@/components/app-invitations/InvitedAsNotice'
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
import { LegalConsentNotice } from '@/components/app-legal/LegalConsentNotice'
{%- endif %}

import { sUseTranslation } from '@/i18n'
import { redirectIfAuthenticated } from '@/lib/getSession'
import { siblingOrigin } from '@/lib/hosts'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}
import { passwordsSignIn } from '@/lib/passwords'
import { requestOrigin } from '@/lib/requestOrigin'
import { minimumAge, passwordMinLength, signupOpen } from '@/lib/signupOpen'

import { PROVIDER_REDIRECT_PATH } from '@{{ cookiecutter.repo_slug }}/auth-api'

export default async function SignupPage() {
  await redirectIfAuthenticated()
  if (!(await signupOpen())) notFound()
  const { t } = await sUseTranslation(['auth'])
  const origin = requestOrigin(await headers())
  const passwords = passwordsSignIn()

  return (
    <AuthCard
      title={t('auth:signupTitle')}
      footer={
        <p className="text-muted-foreground text-center text-sm">
          {t('auth:hasAccountLink')}
          <AuthCardFooterLink href="/auth/login">{t('auth:loginLink')}</AuthCardFooterLink>
        </p>
      }
    >
{%- if cookiecutter.invitations != "excluded" %}
      <InvitedAsNotice />
{%- endif %}
      <SocialLoginSection
        action={`${siblingOrigin(origin, 'auth')}${PROVIDER_REDIRECT_PATH}`}
        callbackUrl={`${origin}/auth/callback-complete?next=${encodeURIComponent('/')}`}
        dividerText={passwords ? t('auth:orDivider') : undefined}
      />
      {passwords && <SignupForm minLength={await passwordMinLength()} minimumAge={await minimumAge()} />}
{%- if cookiecutter.legal_documents != "excluded" %}
      {/* Below both provider buttons and form, covering every way an account starts. */}
      <LegalConsentNotice documents={await legalDocuments()} />
{%- endif %}
    </AuthCard>
  )
}
{%- endif %}
