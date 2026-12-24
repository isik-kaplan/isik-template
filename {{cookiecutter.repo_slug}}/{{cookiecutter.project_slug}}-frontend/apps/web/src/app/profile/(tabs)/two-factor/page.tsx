import { notFound } from 'next/navigation'

import { PasskeyList } from '@/components/app-auth/PasskeyList'
import { RecoveryCodesSection } from '@/components/app-auth/RecoveryCodesSection'
import { TotpSetup } from '@/components/app-auth/TotpSetup'

import { sUseTranslation } from '@/i18n'
import { mfaIsOn } from '@/lib/access'
import { readTwoFactor } from '@/lib/readTwoFactor'
import { formatDay } from '@/lib/secondFactor'
import { passkeySignIn } from '@/lib/signupOpen'

export default async function ProfileTwoFactorPage() {
  if (!mfaIsOn()) notFound()
  // Gating already happened one level up, in profile/layout.tsx.
  const { totp, recoveryCodes, passkeys, requirement, gated } = await readTwoFactor()
  const { t, i18n } = await sUseTranslation(['auth'])
  // Each key spelled out: i18next-parser only finds a literal one.
  let required: string | null = null
  if (requirement?.from) {
    const date = formatDay(requirement.from, i18n.language)
    required = requirement.bySetting
      ? t('auth:twoFactorRequiredBySettingFrom', { date })
      : t('auth:twoFactorRequiredByPolicyFrom', { date })
  } else if (requirement) {
    required = requirement.bySetting ? t('auth:twoFactorRequiredBySetting') : t('auth:twoFactorRequiredByPolicy')
  }

  return (
    <div className="flex flex-col gap-6">
      {required && (
        <div role="status" className="flex flex-col gap-1 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">
          <p>{required}</p>
          {gated && <p className="font-medium">{t('auth:twoFactorGatePrompt')}</p>}
        </div>
      )}
      <TotpSetup {...totp} />
      {recoveryCodes && <RecoveryCodesSection {...recoveryCodes} />}
      <PasskeyList passkeys={passkeys} signsIn={await passkeySignIn()} />
    </div>
  )
}
