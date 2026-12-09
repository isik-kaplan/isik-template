'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useFactorSubmit } from '@/lib/useFactorSubmit'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { RecoveryCodesReveal } from './RecoveryCodesReveal'

export type RecoveryCodesSectionProps = {
  unused: number
  total: number
}

/** How many are left, and a fresh set on demand - the old set stops working the moment it is made. */
export function RecoveryCodesSection({ unused, total }: RecoveryCodesSectionProps) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [codes, setCodes] = useState<string[]>()
  const { isSubmitting, submit } = useFactorSubmit()

  const regenerate = useResumableAct('recovery-codes:regenerate', async () => {
    const regenerated = await submit(() => new AuthApi(authOrigin()).regenerateRecoveryCodes(), {
      success: t('auth:recoveryCodesRegenerated'),
      failure: t('auth:recoveryCodesRegenerateError'),
    })
    if (!regenerated) return
    setCodes(regenerated.data.unused_codes)
    router.refresh()
  })

  return (
    <SettingsPanel
      title={t('auth:recoveryCodesSectionTitle')}
      description={t('auth:recoveryCodesRemaining', { unused, total })}
      actions={
        <Button variant="outline" size="sm" onClick={() => regenerate(undefined)} disabled={isSubmitting}>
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
