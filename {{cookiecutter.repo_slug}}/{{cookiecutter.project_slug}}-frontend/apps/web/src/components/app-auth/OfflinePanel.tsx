'use client'

import Link from 'next/link'

import { useOffline } from '@/components/app/OfflineProvider'
import { SettingsPanel } from '@/components/app/SettingsPanel'
import { buttonVariants } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useSession } from '@/lib/SessionContext'
import { OFFLINE_PATH } from '@/lib/offline'

/** Says this browser keeps a copy, and leads to it. Not shown where it keeps none. */
export function OfflinePanel() {
  const { t } = useClientTranslation(['auth'])
  const { copy } = useOffline()
  const days = useSession()?.user.offline_days
  if (!copy) return null
  return (
    <SettingsPanel
      title={t('auth:offlineHeading')}
      description={t('auth:offlinePanelHint', { count: days })}
      actions={
        <Link href={OFFLINE_PATH} prefetch={false} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          {t('auth:offlinePanelOpen')}
        </Link>
      }
    />
  )
}
