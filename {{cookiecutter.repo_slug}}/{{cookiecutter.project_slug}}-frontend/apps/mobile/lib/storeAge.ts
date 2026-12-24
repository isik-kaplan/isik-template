import * as AgeRange from 'expo-age-range'
import { getLocales } from 'expo-localization'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

/** `unknown` is no answer, declined ones included: the birth date alone counts then. */
export type StoreAnswer = 'old_enough' | 'too_young' | 'confirm_first' | 'withdrawn' | 'unknown'

const KEY = 'store_age'
export const ASKED_AGAIN_AFTER_MS = 24 * 60 * 60 * 1000

/** On this phone alone: whether its store said they are old enough, for which age, and when. Never the range. */
type Kept = { passed: boolean; minimumAge: number; at: number }

async function kept(minimumAge: number): Promise<StoreAnswer | null> {
  const written = await SecureStore.getItemAsync(KEY).catch(() => undefined)
  if (!written) return null
  const last = JSON.parse(written) as Kept
  if (last.minimumAge !== minimumAge || Date.now() - last.at >= ASKED_AGAIN_AFTER_MS) return null
  return last.passed ? 'old_enough' : 'unknown'
}

/** Apple says itself whether a law applies to this person. Google's library can't yet, nor an older iOS: there it is
 *  the phone's own region, against the ones this project was set to ask in. */
async function lawApplies(regions: readonly string[]): Promise<boolean> {
  if (Platform.OS === 'ios') {
    const eligible = await AgeRange.isEligibleForAgeFeaturesAsync().catch(() => null)
    if (eligible !== null) return eligible
  }
  return regions.includes(String(getLocales()[0]?.regionCode))
}

function judged({ lowerBound, upperBound }: AgeRange.AgeRangeResponse, minimumAge: number): StoreAnswer {
  if ((lowerBound ?? 0) >= minimumAge) return 'old_enough'
  if (upperBound === null) return 'unknown'
  // iOS cuts its ranges at the age asked about. Google's are fixed, so one can hold ages on both sides of it.
  return Platform.OS === 'ios' || upperBound < minimumAge ? 'too_young' : 'unknown'
}

async function asked(minimumAge: number): Promise<StoreAnswer> {
  if (Platform.OS === 'android') {
    const status = await AgeRange.requestAgeSignalsAccessAsync()
    if (status === 'VERIFICATION_REQUIRED') return 'confirm_first'
    if (status !== 'SHARED') return 'unknown'
  }
  const range = await AgeRange.requestAgeRangeAsync({ threshold1: minimumAge })
  if (range.significantChangeStatus === 'DECLINED') return 'withdrawn'
  return judged(range, minimumAge)
}

/** What this phone's store says of `minimumAge`, asked at most once a day while nothing is wrong. */
export async function storeSays(minimumAge: number, regions: readonly string[]): Promise<StoreAnswer> {
  const before = await kept(minimumAge)
  if (before) return before
  if (!(await lawApplies(regions))) return 'unknown'
  // Declining rejects on iOS, as not being signed in to the store does.
  const answer = await asked(minimumAge).catch((): StoreAnswer => 'unknown')
  if (answer === 'old_enough' || answer === 'unknown') {
    const keep: Kept = { passed: answer === 'old_enough', minimumAge, at: Date.now() }
    await SecureStore.setItemAsync(KEY, JSON.stringify(keep)).catch(() => undefined)
  }
  return answer
}
