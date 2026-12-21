'use client'

import { BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { eachOf, useBulkAct } from '@/lib/bulkAct'

/** Sending the picked deliveries that were given up on again; the backend refuses while their endpoint is parked. */
export function DeliveriesBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const retry = useBulkAct(
    'webhook-deliveries:retry-picked',
    (ids, key) => eachOf(ids, key, (id, each) => createApi(apiOrigin()).retryStaffWebhookDelivery(id, each)),
    { success: t('auth:staffWebhookRetriedMany'), failure: t('auth:staffWebhookRetryManyError') }
  )
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:staffWebhookRetry'),
          confirm: { title: t('auth:staffWebhookRetryManyTitle'), description: t('auth:staffWebhookRetryHint') },
          run: retry,
        },
      ]}
    />
  )
}
