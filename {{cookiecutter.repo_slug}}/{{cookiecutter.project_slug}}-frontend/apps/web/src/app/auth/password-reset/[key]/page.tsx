{% if cookiecutter.social_login != "excluded" -%}
import { notFound } from 'next/navigation'

{% endif -%}
import { AuthCard } from '@/components/app-auth/AuthCard'
import { ResetPasswordForm } from '@/components/app-auth/ResetPasswordForm'

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.social_login != "excluded" %}
import { passwordsSignIn } from '@/lib/passwords'
{%- endif %}
import { passwordMinLength } from '@/lib/signupOpen'

export default async function PasswordResetPage({ params }: { params: Promise<{ key: string }> }) {
{%- if cookiecutter.social_login != "excluded" %}
  if (!passwordsSignIn()) notFound()
{%- endif %}
  const { key } = await params
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:resetPasswordTitle')}>
      {/* allauth's key contains ":", which Next hands back still percent-encoded. */}
      <ResetPasswordForm resetKey={decodeURIComponent(key)} minLength={await passwordMinLength()} />
    </AuthCard>
  )
}
