'use client'

import { act } from '@/components/app/act'

/** Sends to a parked endpoint again, after asking: whatever made it fail may still be wrong. */
export const UnparkEndpointButton = act({
  name: 'webhook-endpoints:unpark',
  variant: 'default',
  call: (api, { id }: { id: string }, { key }) => api.unparkStaffWebhookEndpoint(id, key),
  words: (t) => ({
    label: t('auth:staffWebhookUnpark'),
    ask: { title: t('auth:staffWebhookUnparkTitle'), hint: t('auth:staffWebhookUnparkHint') },
    done: t('auth:staffWebhookUnparked'),
    failed: t('auth:staffWebhookUnparkError'),
  }),
})
