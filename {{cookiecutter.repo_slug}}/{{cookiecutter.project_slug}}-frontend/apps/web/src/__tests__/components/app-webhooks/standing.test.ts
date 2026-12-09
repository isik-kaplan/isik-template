import { STANDINGS, kindsOf } from '@/components/app-webhooks/standing'

import { describe, expect, it } from 'vitest'

type Endpoint = Parameters<typeof kindsOf>[0]

describe('standing', () => {
  it('offers every standing, parked first as the one somebody has to act on', () => {
    expect(STANDINGS).toEqual(['parked', 'active', 'paused'])
  })

  it('names each kind an endpoint is sent with its variant, and none for an endpoint whose kinds are unsaid', () => {
    const kinds = [
      { kind: 'token_created', variant: null },
      { kind: 'token_revoked', variant: 'ci' },
    ]

    expect(kindsOf({ kinds } as unknown as Endpoint)).toEqual(['token_created', 'token_revoked:ci'])
    expect(kindsOf({} as Endpoint)).toEqual([])
  })
})
