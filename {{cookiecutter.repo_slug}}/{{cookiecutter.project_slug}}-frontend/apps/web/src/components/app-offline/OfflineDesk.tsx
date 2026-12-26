'use client'

import { OfflineInbox } from '@/components/app-offline/OfflineInbox'
import { OfflineProfile } from '@/components/app-offline/OfflineProfile'
import { OfflineStatus } from '@/components/app-offline/OfflineStatus'
import { OfflineWaiting } from '@/components/app-offline/OfflineWaiting'
import { useOffline } from '@/components/app/OfflineProvider'

import { useClientTranslation } from '@/i18n/client'

/** The copy on this device: how fresh it is, what waits to be sent, the inbox and the profile. */
export function OfflineDesk() {
  const { t } = useClientTranslation(['auth'])
  const { copy, ready } = useOffline()
  if (!copy) return <p role="status">{ready ? t('auth:offlineNothingKept') : t('auth:offlineOpening')}</p>
  return (
    <>
      <OfflineStatus copy={copy} />
      <OfflineWaiting copy={copy} />
      <OfflineInbox copy={copy} />
      <OfflineProfile copy={copy} />
    </>
  )
}
