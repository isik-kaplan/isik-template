import { getApi } from './api'
import { revenueCatProvider, unlockAfterPurchase } from '@isikk/core/purchases'
import { Platform } from 'react-native'
import Purchases from 'react-native-purchases'

/** EXPO_PUBLIC_BILLING_ENTITLEMENTS, the backend's BILLING__ENTITLEMENTS: entitlement=feature pairs. */
export function entitlementMapping(): Record<string, string> {
  const mapping: Record<string, string> = {}
  for (const pair of (process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS ?? '').split(',')) {
    const [entitlement, feature] = pair.split('=').map((part: string) => part.trim())
    if (entitlement && feature) mapping[entitlement] = feature
  }
  return mapping
}

// RevenueCat's public SDK keys, one per store: a build without its platform's sells nothing, and says so.
export const store = revenueCatProvider({
  sdk: Purchases,
  platform: Platform.OS,
  keys: {
    ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  },
})

const HERE: Record<string, string> = { ios: 'APP_STORE', android: 'PLAY_STORE' }
const ELSEWHERE: Record<string, 'membershipInAppStore' | 'membershipInPlayStore'> = {
  APP_STORE: 'membershipInAppStore',
  PLAY_STORE: 'membershipInPlayStore',
}

/** Where a plan this phone's own store can't open is managed, as the words for it; null for one it can, or for one
 *  whose store nobody told. */
export function soldElsewhere(soldBy: string) {
  if (!soldBy || soldBy === HERE[Platform.OS]) return null
  return ELSEWHERE[soldBy] ?? 'membershipInAnotherStore'
}

/** The features the backend says they hold now. */
export async function heldFeatures(): Promise<string[]> {
  const { data } = await getApi().features()
  return data?.filter((feature) => feature.held).map((feature) => feature.name) ?? []
}

/** After a purchase or a restore: the store's features at once, then the backend's once its webhook has landed. */
export function unlock(onFeatures: (features: string[]) => void) {
  return unlockAfterPurchase({
    provider: store,
    mapping: entitlementMapping(),
    fetchFeatures: heldFeatures,
    onFeatures,
  })
}
