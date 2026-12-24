'use client'

import Link from 'next/link'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button, buttonVariants } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { SegmentedCodeInput } from '@/components/base/segmented-code-input'

import { useClientTranslation } from '@/i18n/client'
import { type TotpSetupOptions, useTotpSetup } from '@/lib/useTotpSetup'

import { RecoveryCodesReveal } from './RecoveryCodesReveal'

export type TotpSetupProps = TotpSetupOptions & {
  /** Read server-side, because allauth rotates the secret on every status call. */
  secret?: string
}

export function TotpSetup({ secret, ...options }: TotpSetupProps) {
  const { t } = useClientTranslation(['auth'])
  const { step, qr, code, setCode, error, recoveryCodes, isSubmitting, canActivate, activate, deactivate } =
    useTotpSetup(options)

  return (
    <SettingsPanel
      title={t('auth:totpTitle')}
      description={t('auth:totpPanelHint')}
      actions={
        <>
          <Badge variant={step === 'on' ? 'secondary' : 'outline'}>
            {step === 'on' ? t('auth:totpActiveBadge') : t('auth:twoFactorOffBadge')}
          </Badge>
          {step === 'on' && (
            <Button variant="outline" size="sm" onClick={deactivate} disabled={isSubmitting}>
              {t('auth:totpDeactivateAction')}
            </Button>
          )}
        </>
      }
    >
      {(recoveryCodes || step !== 'on') && (
        <SettingsPanelBody>
          {recoveryCodes && <RecoveryCodesReveal codes={recoveryCodes} />}

          {step === 'blocked' && <p className="text-sm text-muted-foreground">{options.blockedReason}</p>}
          {step === 'prove' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">{t('auth:totpProveFirstHint')}</p>
              <Link href={options.proveHref as string} className={buttonVariants()}>
                {t('auth:totpActivateAction')}
              </Link>
            </div>
          )}
          {step === 'enroll' && (
            <form method="post" onSubmit={activate} className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">{t('auth:totpSetupHint')}</p>
              <div className="flex flex-col items-center gap-3 border border-border p-4">
                {qr && (
                  // A data: URI drawn in the browser - next/image has nothing to optimize here.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr} alt={t('auth:totpQrAlt')} width={200} height={200} />
                )}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-sm text-muted-foreground">{t('auth:totpSecretLabel')}</span>
                  <code className="font-mono text-sm break-all" data-testid="totp-secret">
                    {secret}
                  </code>
                </div>
              </div>
              <div className="flex flex-col items-center gap-2">
                <SegmentedCodeInput
                  name="code"
                  groups="3-3"
                  label={t('auth:totpCodeLabel')}
                  digitLabel={(position, total) => t('auth:codeDigitLabel', { position, total })}
                  value={code}
                  onChange={setCode}
                  {...refusedBy('totp_code', error)}
                />
                <FieldError field="totp_code">{error}</FieldError>
              </div>
              <Button type="submit" disabled={!canActivate} className="self-end">
                {t('auth:totpActivateAction')}
              </Button>
            </form>
          )}
        </SettingsPanelBody>
      )}
    </SettingsPanel>
  )
}
