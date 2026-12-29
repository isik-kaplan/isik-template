import { lastTimeZone } from '@/lib/lastTimeZone'
import { TIME_ZONE_COOKIE_NAME } from '@/lib/timeZoneCookie'

import { requestCookies } from '../../support/requests'
import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { afterEach, describe, expect } from 'vitest'

const ZONES = Intl.supportedValuesOf('timeZone')

afterEach(() => {
  requestCookies.value = {}
})

describe('the time zone a browser said it was in', () => {
  test.prop([fc.option(fc.oneof(fc.constantFrom(...ZONES), fc.string()), { nil: undefined })], {
    examples: [[undefined], [''], ['Europe/Berlin'], ['Nowhere/At all']],
  })('is always one that times can be written in, and the one said where that is one', async (said) => {
    requestCookies.value = said === undefined ? {} : { [TIME_ZONE_COOKIE_NAME]: said }

    const zone = await lastTimeZone()

    expect(() => new Date(0).toLocaleString('en', { timeZone: zone })).not.toThrow()
    if (said && ZONES.includes(said)) expect(zone).toBe(said)
    if (!said) expect(zone).toBe('UTC')
  })
})
