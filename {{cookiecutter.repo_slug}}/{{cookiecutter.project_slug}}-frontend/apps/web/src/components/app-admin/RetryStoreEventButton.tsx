'use client'

import { act } from '@/components/app/act'

/** Has an event that failed handled again, after asking; the backend refuses one that has been already. */
export const RetryStoreEventButton = act({
  name: 'store-events:retry',
  call: (api, { id }: { id: string }, { key }) => api.retryStoreEvent(id, key),
  words: (t) => ({
    label: t('auth:storeEventsRetry'),
    ask: { title: t('auth:storeEventsRetryTitle'), hint: t('auth:storeEventsRetryHint') },
    done: t('auth:storeEventsRetried'),
    failed: t('auth:storeEventsRetryError'),
  }),
})
