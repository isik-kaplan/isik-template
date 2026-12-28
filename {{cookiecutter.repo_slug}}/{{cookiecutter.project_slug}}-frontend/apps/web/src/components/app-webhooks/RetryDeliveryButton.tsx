'use client'

import { act } from '@/components/app/act'

/** Sends a delivery that was given up on again, after asking; the backend refuses while its endpoint is parked. */
export const RetryDeliveryButton = act({
  name: 'webhook-deliveries:retry',
  call: (api, { id }: { id: string }, { key }) => api.retryStaffWebhookDelivery(id, key),
  words: (t) => ({
    label: t('auth:staffWebhookRetry'),
    ask: { title: t('auth:staffWebhookRetryTitle'), hint: t('auth:staffWebhookRetryHint') },
    done: t('auth:staffWebhookRetried'),
    failed: t('auth:staffWebhookRetryError'),
  }),
})
