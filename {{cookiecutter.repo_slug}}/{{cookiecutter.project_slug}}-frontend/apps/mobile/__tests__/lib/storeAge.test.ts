import { ASKED_AGAIN_AFTER_MS, storeSays } from '@/lib/storeAge'

import * as AgeRange from 'expo-age-range'
import { Platform } from 'react-native'

const mockKept = new Map<string, string>()
let mockLocked = false
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => {
    if (mockLocked) throw new Error('locked')
    return mockKept.get(key) ?? null
  },
  setItemAsync: async (key: string, value: string) => {
    if (mockLocked) throw new Error('locked')
    mockKept.set(key, value)
  },
}))
let mockLocales: { regionCode: string | null }[] = []
jest.mock('expo-localization', () => ({ getLocales: () => mockLocales }))

const eligible = jest.mocked(AgeRange.isEligibleForAgeFeaturesAsync)
const access = jest.mocked(AgeRange.requestAgeSignalsAccessAsync)
const range = jest.mocked(AgeRange.requestAgeRangeAsync)
const NOW = Date.parse('2027-03-01T12:00:00Z')

function on(platform: 'ios' | 'android') {
  Platform.OS = platform
}

describe('storeSays', () => {
  const original = Platform.OS

  beforeEach(() => {
    jest.clearAllMocks()
    mockKept.clear()
    mockLocked = false
    mockLocales = [{ regionCode: 'US' }]
    eligible.mockResolvedValue(true)
    access.mockResolvedValue('SHARED')
    range.mockResolvedValue({ lowerBound: 18, upperBound: null })
    jest.spyOn(Date, 'now').mockReturnValue(NOW)
  })

  afterEach(() => {
    Platform.OS = original
    jest.restoreAllMocks()
  })

  it.each([
    ['ios', 13, null, 'old_enough'],
    ['ios', 18, null, 'old_enough'],
    ['ios', null, 12, 'too_young'],
    // Cut at the age asked about, so anything below it is below, whichever way Apple counts the bound.
    ['ios', null, 13, 'too_young'],
    ['ios', null, null, 'unknown'],
    ['android', 13, 15, 'old_enough'],
    ['android', 0, 12, 'too_young'],
    // One of Google's own ranges, with ages on both sides: it says nothing of 13.
    ['android', 11, 13, 'unknown'],
    ['android', 0, 13, 'unknown'],
    ['android', null, null, 'unknown'],
    ['android', 12, null, 'unknown'],
  ] as const)('on %s reads %s to %s, for an age of 13, as %s', async (platform, lowerBound, upperBound, expected) => {
    on(platform)
    range.mockResolvedValue({ lowerBound, upperBound })

    expect(await storeSays(13, ['US'])).toBe(expected)
    expect(range.mock.calls).toEqual([[{ threshold1: 13 }]])
  })

  it.each([
    ['ios', true, 'FR', 1],
    // Apple's word goes before the list.
    ['ios', false, 'US', 0],
    ['ios', null, 'US', 1],
    ['ios', null, 'FR', 0],
    ['android', true, 'US', 1],
    ['android', true, 'FR', 0],
    ['android', true, null, 0],
  ] as const)('on %s, with Apple saying %s, in %s asks %s times', async (platform, says, regionCode, times) => {
    on(platform)
    eligible.mockResolvedValue(says)
    mockLocales = [{ regionCode }]

    await storeSays(13, ['US'])

    expect(range).toHaveBeenCalledTimes(times)
    expect(eligible).toHaveBeenCalledTimes(platform === 'ios' ? 1 : 0)
    // Nothing is kept of somebody no law is asked about.
    expect(mockKept.size).toBe(times)
  })

  it('goes by the list when Apple fails to say, and asks nobody on a phone with no region', async () => {
    on('ios')
    eligible.mockRejectedValue(new Error('not signed in'))
    expect(await storeSays(13, ['US'])).toBe('old_enough')

    mockKept.clear()
    mockLocales = []
    expect(await storeSays(13, ['US'])).toBe('unknown')
    expect(range).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['VERIFICATION_REQUIRED', 'confirm_first', 0],
    ['NOT_SHARED', 'unknown', 1],
    [null, 'unknown', 1],
  ] as const)('on Android takes %s for %s, and reads no range', async (status, expected, kept) => {
    on('android')
    access.mockResolvedValue(status)

    expect(await storeSays(13, ['US'])).toBe(expected)
    expect(range).not.toHaveBeenCalled()
    expect(mockKept.size).toBe(kept)
  })

  it("asks no access on iOS, whose own prompt is the range's", async () => {
    on('ios')
    await storeSays(13, [])
    expect(access).not.toHaveBeenCalled()
  })

  it.each([
    ['DECLINED', 'withdrawn'],
    ['PENDING', 'old_enough'],
    ['APPROVED', 'old_enough'],
  ] as const)("takes a parent's %s for %s", async (significantChangeStatus, expected) => {
    on('android')
    range.mockResolvedValue({ lowerBound: 13, upperBound: 15, significantChangeStatus })

    expect(await storeSays(13, ['US'])).toBe(expected)
  })

  it('takes a refusal to share for no answer', async () => {
    on('ios')
    range.mockRejectedValue(Object.assign(new Error('declined'), { code: 'ERR_AGE_RANGE_USER_DECLINED' }))

    expect(await storeSays(13, [])).toBe('unknown')
  })

  it('keeps on this phone only whether it passed, for which age, and when', async () => {
    on('android')
    range.mockResolvedValue({ lowerBound: 13, upperBound: 15, installId: 'abc', ageRangeSource: 'TIER_B' })
    await storeSays(13, ['US'])

    expect([...mockKept].map(([key, value]) => [key, JSON.parse(value)])).toEqual([
      ['store_age', { passed: true, minimumAge: 13, at: NOW }],
    ])
  })

  it('asks again after a day, or for another age, and not before', async () => {
    on('ios')
    expect(ASKED_AGAIN_AFTER_MS).toBe(86_400_000)
    expect(await storeSays(13, [])).toBe('old_enough')
    range.mockResolvedValue({ lowerBound: null, upperBound: null })

    jest.mocked(Date.now).mockReturnValue(NOW + ASKED_AGAIN_AFTER_MS - 1)
    expect(await storeSays(13, [])).toBe('old_enough')
    expect(range).toHaveBeenCalledTimes(1)

    jest.mocked(Date.now).mockReturnValue(NOW + ASKED_AGAIN_AFTER_MS)
    expect(await storeSays(13, [])).toBe('unknown')
    expect(await storeSays(13, [])).toBe('unknown')
    expect(range).toHaveBeenCalledTimes(2)

    await storeSays(16, [])
    expect(range).toHaveBeenCalledTimes(3)
  })

  it('keeps nothing of somebody too young, who is asked again', async () => {
    on('ios')
    range.mockResolvedValue({ lowerBound: null, upperBound: 12 })

    await storeSays(13, [])

    expect(mockKept.size).toBe(0)
  })

  it('answers all the same while the keychain is locked', async () => {
    on('ios')
    mockLocked = true

    expect(await storeSays(13, [])).toBe('old_enough')
  })
})
