import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'
import { VerifyPhoneForm } from '@/components/app-auth/VerifyPhoneForm'

import { sUseTranslation } from '@/i18n'
import { afterSignIn } from '@/lib/afterSignIn'
import { textsGoToLog } from '@/lib/signupOpen'

// Where a signup with a number, or a login by a number never verified, answers the texted code.
export default async function VerifyPhonePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const { t } = await sUseTranslation(['auth'])
  const toLog = await textsGoToLog()

  return (
    <AuthCard
      title={toLog ? t('auth:verifyPhoneTitleToLog') : t('auth:verifyPhoneTitle')}
      footer={
        <AuthCardFooterLink href="/auth/login" className="block text-center">
          {t('auth:twoFactorBackToLogin')}
        </AuthCardFooterLink>
      }
    >
      <p className="text-muted-foreground text-sm">{toLog ? t('auth:phoneTextToLog') : t('auth:verifyPhoneBody')}</p>
      <VerifyPhoneForm redirectTo={afterSignIn(next)} />
    </AuthCard>
  )
}
