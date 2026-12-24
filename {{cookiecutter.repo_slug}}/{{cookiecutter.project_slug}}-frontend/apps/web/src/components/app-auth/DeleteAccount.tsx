'use client'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useAccountDeletion } from '@/lib/useAccountDeletion'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Asking for the account to be deleted. The backend first sends them off to prove it is them. */
export function DeleteAccount({ deletion }: { deletion: ApiType<'AccountDeletion'> }) {
  const { t } = useClientTranslation(['auth'])
  const { confirming, asking, start, keep, confirm } = useAccountDeletion()

  return (
    <SettingsPanel
      tone="danger"
      title={t('auth:profileDeleteTitle')}
      footer={
        confirming ? (
          <>
            <Button variant="outline" disabled={asking} onClick={keep}>
              {t('auth:profileDeleteKeep')}
            </Button>
            <Button variant="destructive" disabled={asking} onClick={confirm}>
              {t('auth:profileDeleteConfirm')}
            </Button>
          </>
        ) : (
          <Button variant="destructive" onClick={start}>
            {t('auth:profileDeleteStart')}
          </Button>
        )
      }
    >
      <SettingsPanelBody className="gap-2">
        <p className="text-sm text-muted-foreground">
          {deletion.deletion_mode === 'anonymize' ? t('auth:profileDeleteAnonymizes') : t('auth:profileDeleteErases')}
        </p>
        <p className="text-sm text-muted-foreground">{t('auth:profileDeleteWhen', { count: deletion.after_days })}</p>
        {deletion.store_subscription_renews && (
          <p className="text-sm font-medium">{t('auth:profileDeleteStoreSubscription')}</p>
        )}
      </SettingsPanelBody>
    </SettingsPanel>
  )
}
