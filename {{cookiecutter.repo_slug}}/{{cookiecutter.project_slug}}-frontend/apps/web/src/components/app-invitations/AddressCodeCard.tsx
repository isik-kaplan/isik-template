import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'

import { sUseTranslation } from '@/i18n'
import { LOGIN_PATH } from '@/lib/sessionChannel'

import type { AwaitedCode } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { AddressCodeForm } from './AddressCodeForm'

/** Where somebody who signed up through an invitation types the code mailed to its address. */
export async function AddressCodeCard({ awaited: { email, invited_by } }: { awaited: AwaitedCode }) {
  const { t } = await sUseTranslation(['auth'])
  return (
    <AuthCard
      title={t('auth:addressCodeTitle')}
      footer={
        <AuthCardFooterLink href={LOGIN_PATH} className="block text-center">
          {t('auth:backToLoginLink')}
        </AuthCardFooterLink>
      }
    >
      <p className="text-muted-foreground text-sm">
        {invited_by ? t('auth:addressCodeBodyFrom', { email, name: invited_by }) : t('auth:addressCodeBody', { email })}
      </p>
      <AddressCodeForm />
    </AuthCard>
  )
}
