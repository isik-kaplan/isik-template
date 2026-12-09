{% if cookiecutter.social_login != "excluded" -%}
import { notFound } from 'next/navigation'

{% endif -%}
import { AuthCard } from '@/components/app-auth/AuthCard'
import { ForgotPasswordForm } from '@/components/app-auth/ForgotPasswordForm'

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.social_login != "excluded" %}
import { passwordsSignIn } from '@/lib/passwords'
{%- endif %}

export default async function ForgotPasswordPage() {
{%- if cookiecutter.social_login != "excluded" %}
  if (!passwordsSignIn()) notFound()
{%- endif %}
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:forgotPasswordTitle')} description={t('auth:forgotPasswordDescription')}>
      <ForgotPasswordForm />
    </AuthCard>
  )
}
