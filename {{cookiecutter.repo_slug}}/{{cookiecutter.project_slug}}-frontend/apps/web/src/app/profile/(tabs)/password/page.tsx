{% if cookiecutter.social_login != "excluded" -%}
import { notFound } from 'next/navigation'

{% endif -%}
import { ChangePasswordForm } from '@/components/app-auth/ChangePasswordForm'
import { SettingsPanel } from '@/components/app/SettingsPanel'

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.social_login != "excluded" %}
import { passwordsSignIn } from '@/lib/passwords'
{%- endif %}
import { passwordMinLength } from '@/lib/signupOpen'

export default async function ProfilePasswordPage() {
{%- if cookiecutter.social_login != "excluded" %}
  if (!passwordsSignIn()) notFound()
{%- endif %}
  const { t } = await sUseTranslation(['auth'])
  return (
    <SettingsPanel title={t('auth:profilePasswordPanelTitle')} description={t('auth:profilePasswordPanelHint')}>
      <ChangePasswordForm minLength={await passwordMinLength()} />
    </SettingsPanel>
  )
}
