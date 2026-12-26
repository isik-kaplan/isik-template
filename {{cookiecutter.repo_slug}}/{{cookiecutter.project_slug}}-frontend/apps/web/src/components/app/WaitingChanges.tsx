'use client'

import Link from 'next/link'

import { useOffline } from '@/components/app/OfflineProvider'

import { useClientTranslation } from '@/i18n/client'
import { OFFLINE_PATH } from '@/lib/offline'

import { useSyncStatus } from '@isikk/core/sync/react'

/** How many changes wait to be sent from this device, as a way to them; nothing while none do. */
export function WaitingChanges() {
  const { t } = useClientTranslation(['auth'])
  const status = useSyncStatus(useOffline().copy)
  const count = status ? status.pending + status.dead : 0
  if (count === 0) return null
  return (
    <Link href={OFFLINE_PATH} prefetch={false} className="text-sm underline underline-offset-4">
      {t('auth:offlineWaitingCount', { count })}
    </Link>
  )
}
