'use client'

import { bulkActs } from '@/components/app/act'

import { eachOf } from '@/lib/bulkAct'

/** Sending the picked deliveries that were given up on again; the backend refuses while their endpoint is parked. */
export const DeliveriesBulkActions = bulkActs([
  {
    name: 'webhook-deliveries:retry-picked',
    call: (api, ids, { key }) => eachOf(ids, key, (id, itsKey) => api.retryStaffWebhookDelivery(id, itsKey)),
    words: (t) => ({
      label: t('auth:staffWebhookRetry'),
      title: t('auth:staffWebhookRetryManyTitle'),
      hint: t('auth:staffWebhookRetryHint'),
      done: t('auth:staffWebhookRetriedMany'),
      failed: t('auth:staffWebhookRetryManyError'),
    }),
  },
])
