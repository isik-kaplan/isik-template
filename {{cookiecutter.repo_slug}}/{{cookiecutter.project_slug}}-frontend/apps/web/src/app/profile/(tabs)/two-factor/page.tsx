import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { PasskeyList } from '@/components/app-auth/PasskeyList'
import { RecoveryCodesSection } from '@/components/app-auth/RecoveryCodesSection'
import { TotpSetup } from '@/components/app-auth/TotpSetup'

import { sUseTranslation } from '@/i18n'
import { mfaIsOn } from '@/lib/access'
import { siblingOrigin } from '@/lib/hosts'
import { REAUTHENTICATION_REQUIRED_HEADER, provePath } from '@/lib/reauthentication'
import { fetchOrigin } from '@/lib/requestOrigin'
import { formatDay, secondFactorGated } from '@/lib/secondFactor'
import { serverApi } from '@/lib/serverApi'
import { passkeySignIn } from '@/lib/signupOpen'
import { visitorFetch } from '@/lib/visitor'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { detailOf } from '@isikk/core/allauth'

export default async function ProfileTwoFactorPage() {
  if (!mfaIsOn()) notFound()
  // Gating already happened one level up, in profile/layout.tsx.
  const requestHeaders = await headers()
  const authOrigin = siblingOrigin(fetchOrigin(requestHeaders), 'auth')
  const authApi = new AuthApi(authOrigin, {
    cookieHeader: requestHeaders.get('cookie') ?? undefined,
    baseFetch: visitorFetch(requestHeaders),
  })
  // Read here: allauth rotates the secret on every status call, voiding a QR code on screen. `me` is one of the few
  // reads the second-factor gate lets through, so this page opens for whoever it turns away.
  const [totp, { data: listed }, { data: me }] = await Promise.all([
    authApi.totpStatus(),
    authApi.authenticators(),
    (await serverApi()).me(),
  ])
  const { t, i18n } = await sUseTranslation(['auth'])
  // Not the recovery-codes endpoint: reading it spends the one viewing MFA_RECOVERY_CODES_SHOW_ONCE allows.
  const authenticators = listed?.data ?? []
  const recoveryCodes = authenticators.find((authenticator) => authenticator.type === 'recovery_codes')
  const passkeys = authenticators
    .filter((authenticator) => authenticator.type === 'webauthn')
    .map((authenticator) => ({
      id: authenticator.id as number,
      name: authenticator.name as string,
      createdAt: authenticator.created_at,
    }))
  // Asked before a secret is handed out, so a proof never leads away from a scanned QR code.
  const needsProof = totp.response?.headers.get(REAUTHENTICATION_REQUIRED_HEADER) === '1'
  const setup = totp.error && 'meta' in totp.error ? totp.error.meta : undefined
  const factor = me?.second_factor
  const bySetting = factor?.reason === 'setting'
  const from = factor?.required_from ? formatDay(factor.required_from, i18n.language) : null
  // Each key spelled out: i18next-parser only finds a literal one.
  let requirement: string | null = null
  if (factor?.required && from !== null) {
    requirement = bySetting
      ? t('auth:twoFactorRequiredBySettingFrom', { date: from })
      : t('auth:twoFactorRequiredByPolicyFrom', { date: from })
  } else if (factor?.required) {
    requirement = bySetting ? t('auth:twoFactorRequiredBySetting') : t('auth:twoFactorRequiredByPolicy')
  }
  const gated = factor !== undefined && secondFactorGated(factor)

  return (
    <div className="flex flex-col gap-6">
      {requirement && (
        <div role="status" className="flex flex-col gap-1 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">
          <p>{requirement}</p>
          {gated && <p className="font-medium">{t('auth:twoFactorGatePrompt')}</p>}
        </div>
      )}
      <TotpSetup
        active={Boolean(totp.data)}
        secret={setup?.secret}
        totpUrl={setup?.totp_url}
        proveHref={needsProof ? provePath('/profile/two-factor') : undefined}
        blockedReason={needsProof ? undefined : detailOf(totp.error)}
      />
      {recoveryCodes && (
        <RecoveryCodesSection
          unused={recoveryCodes.unused_code_count as number}
          total={recoveryCodes.total_code_count as number}
        />
      )}
      <PasskeyList passkeys={passkeys} signsIn={await passkeySignIn()} />
    </div>
  )
}
