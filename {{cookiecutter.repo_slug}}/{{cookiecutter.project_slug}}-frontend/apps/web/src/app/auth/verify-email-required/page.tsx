import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'
{%- if cookiecutter.invitations != "excluded" %}
import { AddressCodeCard } from '@/components/app-invitations/AddressCodeCard'
{%- endif %}

import { sUseTranslation } from '@/i18n'
{%- if cookiecutter.invitations != "excluded" %}
import { awaitedCode } from '@/lib/invited'
{%- endif %}
import { LOGIN_PATH } from '@/lib/sessionChannel'

export default async function VerifyEmailRequiredPage() {
{%- if cookiecutter.invitations != "excluded" %}
  const awaited = await awaitedCode()
  if (awaited) return <AddressCodeCard awaited={awaited} />
{%- endif %}
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard
      title={t('auth:verifyEmailRequiredTitle')}
      footer={
        <AuthCardFooterLink href={LOGIN_PATH} className="block text-center">
          {t('auth:backToLoginLink')}
        </AuthCardFooterLink>
      }
    >
      <p className="text-muted-foreground text-sm">{t('auth:verifyEmailRequiredBody')}</p>
    </AuthCard>
  )
}
