{% if cookiecutter.social_login != "excluded" -%}
import { notFound } from 'next/navigation'

{% endif -%}
import { AuthCard } from '@/components/app-auth/AuthCard'

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.social_login != "excluded" %}
import { passwordsSignIn } from '@/lib/passwords'
{%- endif %}

export default async function PasswordResetEmailSentPage() {
{%- if cookiecutter.social_login != "excluded" %}
  if (!passwordsSignIn()) notFound()
{%- endif %}
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:passwordResetEmailSentTitle')}>
      <p className="text-muted-foreground text-sm">{t('auth:passwordResetEmailSentBody')}</p>
    </AuthCard>
  )
}
