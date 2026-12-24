import { formatDay, mayStayUngated, secondFactorDue, secondFactorGated } from '@/lib/secondFactor'

import { describe, expect, it } from 'vitest'

const factor = (fields: Partial<Parameters<typeof secondFactorGated>[0]> = {}) => ({
  required: true,
  required_from: null,
  reason: 'policy' as const,
  has: false,
  ...fields,
})

describe('secondFactorDue', () => {
  it('names the day while it is ahead and they have none', () => {
    expect(secondFactorDue(factor({ required_from: '2027-01-15' }))).toBe('2027-01-15')
  })

  it.each([
    ['nothing is known', undefined],
    ['it is not required', factor({ required: false, required_from: '2027-01-15', reason: null })],
    ['they already have one', factor({ required_from: '2027-01-15', has: true })],
    ['the day has come', factor()],
  ])('names none when %s', (_, given) => {
    expect(secondFactorDue(given)).toBeNull()
  })
})

describe('secondFactorGated', () => {
  it('is gated once the day has come and they have none', () => {
    expect(secondFactorGated(factor())).toBe(true)
  })

  it.each([
    ['it is not required', factor({ required: false, reason: null })],
    ['they have one', factor({ has: true })],
    ['the day is still ahead', factor({ required_from: '2027-01-15' })],
  ])('is not gated when %s', (_, given) => {
    expect(secondFactorGated(given)).toBe(false)
  })
})

describe('formatDay', () => {
  it('spells the day out in the language given, never the day before', () => {
    expect(formatDay('2027-01-15', 'en')).toBe('January 15, 2027')
  })
})

describe('mayStayUngated', () => {
  it('lets a held person set one up, sign in or out, and read the docs and what is new, and nothing else', () => {
    const open = ['/profile/two-factor', '/auth/logout', '/docs/storage', '/whats-new']
    expect(open.map(mayStayUngated)).toEqual([true, true, true, true])
    expect(['/', '/profile', '/admin', '/webhooks'].map(mayStayUngated)).toEqual([false, false, false, false])
  })
})
