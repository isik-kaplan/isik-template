'use client'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsPanelBody, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useWhen } from '@/lib/useDays'
import { usePasskeys } from '@/lib/usePasskeys'

import { RecoveryCodesReveal } from './RecoveryCodesReveal'
import { toDate } from '@isikk/core'
import { inASecureContext } from '@isikk/core/webauthn'

export type Passkey = {
  id: number
  name: string
  /** Seconds since the epoch, as allauth sends it. */
  createdAt: number
}

export type PasskeyListProps = {
  passkeys: Passkey[]
  /** Where a passkey alone signs in, a new one is made able to: discoverable, and checking who holds it. */
  signsIn?: boolean
}

export function PasskeyList({ passkeys, signsIn = false }: PasskeyListProps) {
  const { t } = useClientTranslation(['auth'])
  const { date } = useWhen()
  const { usable, remove, enroll, isEnrolling, removingId, recoveryCodes } = usePasskeys({ signsIn })
  return (
    <SettingsPanel
      title={t('auth:passkeyTitle')}
      description={t('auth:passkeyHint')}
      actions={
        <>
          <Badge variant={passkeys.length > 0 ? 'secondary' : 'outline'}>
            {passkeys.length > 0 ? t('auth:twoFactorOnBadge') : t('auth:twoFactorOffBadge')}
          </Badge>
          {usable && (
            <Button onClick={enroll} disabled={isEnrolling} variant="outline" size="sm">
              {t('auth:passkeyEnrollAction')}
            </Button>
          )}
        </>
      }
    >
      {recoveryCodes && (
        <SettingsPanelBody className="border-b border-border">
          <RecoveryCodesReveal codes={recoveryCodes} />
        </SettingsPanelBody>
      )}
      {passkeys.length > 0 && (
        <SettingsRows>
          {passkeys.map((passkey) => (
            <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{passkey.name}</span>
                <span className="text-sm text-muted-foreground">
                  {t('auth:passkeyAddedOn', { date: date(toDate(passkey.createdAt, 'seconds')) })}
                </span>
              </div>
              <ConfirmButton
                label={t('auth:passkeyRemoveAction')}
                name={t('auth:passkeyRemoveLabel', { name: passkey.name })}
                title={t('auth:passkeyRemoveTitle', { name: passkey.name })}
                hint={t('auth:passkeyRemoveHint')}
                destructive
                disabled={removingId !== null}
                onConfirm={() => remove(passkey.id)}
              />
            </li>
          ))}
        </SettingsRows>
      )}
      {passkeys.length === 0 && usable && <EmptyState>{t('auth:passkeyNone')}</EmptyState>}
      {!usable && (
        <SettingsPanelBody className={passkeys.length > 0 ? 'border-t border-border' : undefined}>
          <p className="text-sm text-muted-foreground">
            {inASecureContext() ? t('auth:passkeyBrowserUnsupported') : t('auth:passkeyInsecureOrigin')}
          </p>
        </SettingsPanelBody>
      )}
    </SettingsPanel>
  )
}
