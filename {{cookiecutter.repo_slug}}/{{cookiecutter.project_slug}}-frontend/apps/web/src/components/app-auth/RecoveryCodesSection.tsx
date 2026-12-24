'use client'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useRecoveryCodes } from '@/lib/useRecoveryCodes'

import { RecoveryCodesReveal } from './RecoveryCodesReveal'

export type RecoveryCodesSectionProps = {
  unused: number
  total: number
}

/** How many are left, and a fresh set on demand - the old set stops working the moment it is made. */
export function RecoveryCodesSection({ unused, total }: RecoveryCodesSectionProps) {
  const { t } = useClientTranslation(['auth'])
  const { codes, isSubmitting, regenerate } = useRecoveryCodes()

  return (
    <SettingsPanel
      title={t('auth:recoveryCodesSectionTitle')}
      description={t('auth:recoveryCodesRemaining', { unused, total })}
      actions={
        <Button variant="outline" size="sm" onClick={regenerate} disabled={isSubmitting}>
          {t('auth:recoveryCodesRegenerateAction')}
        </Button>
      }
    >
      {codes && (
        <SettingsPanelBody>
          <RecoveryCodesReveal codes={codes} />
        </SettingsPanelBody>
      )}
    </SettingsPanel>
  )
}
