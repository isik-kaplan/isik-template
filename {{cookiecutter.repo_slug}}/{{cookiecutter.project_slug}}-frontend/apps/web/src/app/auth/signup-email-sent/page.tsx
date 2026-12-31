import { AuthCard } from '@/components/app-auth/AuthCard'
{%- if cookiecutter.invitations != "excluded" %}
import { AddressCodeCard } from '@/components/app-invitations/AddressCodeCard'
{%- endif %}

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.invitations != "excluded" %}
import { awaitedCode } from '@/lib/invited'
{%- endif %}

export default async function SignupEmailSentPage() {
{%- if cookiecutter.invitations != "excluded" %}
  const awaited = await awaitedCode()
  if (awaited) return <AddressCodeCard awaited={awaited} />
{%- endif %}
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:signupEmailSentTitle')}>
      <p className="text-muted-foreground text-sm">{t('auth:signupEmailSentBody')}</p>
    </AuthCard>
  )
}
