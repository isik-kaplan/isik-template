import type { Translate } from '@/i18n/config'
import { EVENT_TYPES, OUTCOMES, outcomeOf } from '@/lib/storeEvents'

import { describe, expect, it } from 'vitest'

const t = ((key: string) => key) as unknown as Translate

describe('store events', () => {
  it('offers each outcome, worded and worn as itself', () => {
    expect(OUTCOMES.map((outcome) => outcomeOf(outcome, t))).toEqual([
      { label: 'auth:storeEventsHandled', variant: 'secondary' },
      { label: 'auth:storeEventsWaiting', variant: 'outline' },
      { label: 'auth:storeEventsFailed', variant: 'destructive' },
    ])
  })

  it('offers the types RevenueCat names, as it names them', () => {
    expect(EVENT_TYPES).toEqual([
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
    ])
  })
})
