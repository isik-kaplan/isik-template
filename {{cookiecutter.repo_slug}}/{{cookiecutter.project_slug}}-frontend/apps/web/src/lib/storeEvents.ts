import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Outcome = ApiType<'StoreEvent'>['outcome']

export const OUTCOMES: Outcome[] = ['handled', 'waiting', 'failed']

// RevenueCat's event types as its webhook and its documentation name them, so they stay as they are in any language.
export const EVENT_TYPES = [
  'INITIAL_PURCHASE',
  'RENEWAL',
  'CANCELLATION',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_PAUSED',
  'SUBSCRIPTION_EXTENDED',
  'EXPIRATION',
  'BILLING_ISSUE',
  'PRODUCT_CHANGE',
  'TRANSFER',
  'TEST',
]

/** What became of an event, and the badge it wears. */
export function outcomeOf(outcome: Outcome, t: Translate) {
  if (outcome === 'failed') return { label: t('auth:storeEventsFailed'), variant: 'destructive' as const }
  if (outcome === 'waiting') return { label: t('auth:storeEventsWaiting'), variant: 'outline' as const }
  return { label: t('auth:storeEventsHandled'), variant: 'secondary' as const }
}
