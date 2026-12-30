'use client'

import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { type PhoneNumber, usePhoneNumber } from '@/lib/usePhoneNumber'

/** The account's number, and a new one under it until the code texted to it comes back, when it replaces the old. */
export function PhoneSection({
  initialPhone,
  initialPending = null,
  toLog = false,
}: {
  initialPhone: PhoneNumber | null
  initialPending?: string | null
  /** Whether the code reaches only the backend's log. */
  toLog?: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const { number, code, change, verify, resend, forget, phone, pending, isRowBusy } = usePhoneNumber({
    initialPhone,
    initialPending,
  })
  const badge = (verified: boolean) => (
    <Badge variant={verified ? 'default' : 'outline'}>
      {verified ? t('auth:profileEmailVerifiedBadge') : t('auth:profileEmailUnverifiedBadge')}
    </Badge>
  )

  return (
    <SettingsPanel
      title={t('auth:profilePhonePanelTitle')}
      description={t('auth:profilePhonePanelHint')}
      footer={
        <form method="post" onSubmit={change} className="flex w-full items-start gap-2">
          <Input
            name="phone"
            type="tel"
            autoComplete="tel"
            aria-label={t('auth:signupPhoneLabel')}
            placeholder="+14155550123"
            value={number.formState.phone}
            onChange={number.handleFormStateEvent('phone')}
            errorText={(number.formErrors?.phone ?? number.formErrors?.non_field_errors)?.join('\n')}
          />
          <Button type="submit" disabled={number.isSubmitting}>
            {phone ? t('auth:profilePhoneChangeSubmit') : t('auth:profilePhoneAddSubmit')}
          </Button>
        </form>
      }
    >
      {!phone && !pending && <EmptyState>{t('auth:profilePhoneNone')}</EmptyState>}
      <SettingsRows>
        {phone && <SettingsRow label={<span>{phone.phone}</span>} badges={badge(phone.verified)} />}
        {pending && (
          <SettingsRow
            label={<span>{pending}</span>}
            badges={badge(false)}
            description={
              <form method="post" onSubmit={verify} className="flex flex-col gap-2">
                <p>{toLog ? t('auth:phoneTextToLog') : t('auth:profilePhoneCodeSent', { phone: pending })}</p>
                <div className="flex items-start gap-2">
                  <Input
                    name="code"
                    autoComplete="one-time-code"
                    aria-label={t('auth:verifyPhoneCodeLabel')}
                    value={code.formState.code}
                    onChange={code.handleFormStateEvent('code')}
                    errorText={(code.formErrors?.code ?? code.formErrors?.non_field_errors)?.join('\n')}
                  />
                  <Button type="submit" disabled={code.isSubmitting}>
                    {t('auth:verifyPhoneSubmit')}
                  </Button>
                </div>
              </form>
            }
          >
            <Button variant="ghost" size="sm" disabled={isRowBusy} onClick={resend}>
              {t('auth:verifyPhoneResend')}
            </Button>
            <Button variant="ghost" size="sm" disabled={isRowBusy} onClick={forget}>
              {t('auth:profileEmailRemoveAction')}
            </Button>
          </SettingsRow>
        )}
      </SettingsRows>
    </SettingsPanel>
  )
}
