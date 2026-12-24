'use client'

import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'
import { SegmentedCodeInput } from '@/components/base/segmented-code-input'

import { useClientTranslation } from '@/i18n/client'
import { type MfaChallengeOptions, useMfaChallenge } from '@/lib/useMfaChallenge'

/** The second step of a login whose password was right. */
export function MfaChallengeForm(options: MfaChallengeOptions) {
  const { t } = useClientTranslation(['auth'])
  const challenge = useMfaChallenge(options)
  const { code, setCode, error, usesRecoveryCode } = challenge
  // A refused passkey says nothing of the code beside it.
  const refused = refusedBy('second-factor', challenge.codeRefused)

  return (
    <div className="flex flex-col gap-4">
      <form method="post" onSubmit={challenge.submitCode} className="flex flex-col gap-4">
        {usesRecoveryCode ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">{t('auth:twoFactorRecoveryHint')}</p>
            <Label htmlFor="recovery-code">{t('auth:twoFactorRecoveryCodeLabel')}</Label>
            <Input
              id="recovery-code"
              name="code"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value)}
              {...refused}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-muted-foreground">{t('auth:twoFactorTotpHint')}</p>
            <SegmentedCodeInput
              name="code"
              groups="3-3"
              label={t('auth:totpCodeLabel')}
              digitLabel={(position, total) => t('auth:codeDigitLabel', { position, total })}
              value={code}
              onChange={setCode}
              {...refused}
              autoFocus
            />
          </div>
        )}
        <FieldError field="second-factor">{error}</FieldError>
        <Button type="submit" className="w-full" disabled={!challenge.canSubmitCode}>
          {t('auth:twoFactorSubmit')}
        </Button>
      </form>
      {challenge.offersPasskey && (
        <Button
          variant="outline"
          className="w-full"
          onClick={challenge.answerWithPasskey}
          disabled={challenge.isSubmitting}
        >
          {t('auth:twoFactorPasskeyAction')}
        </Button>
      )}
      {challenge.offersOtherCode && (
        <Button variant="link" size="sm" onClick={challenge.switchCode}>
          {usesRecoveryCode ? t('auth:twoFactorUseTotp') : t('auth:twoFactorUseRecoveryCode')}
        </Button>
      )}
    </div>
  )
}
