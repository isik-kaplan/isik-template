import { useEffect } from 'react'

import { keepCopy } from './offline'
import { AppState } from 'react-native'

/** Keeps the signed-in person's copy on this phone, looked at again whenever the app comes back in front. */
export function useKeepCopy(signedIn: boolean | null): void {
  useEffect(() => {
    if (!signedIn) return
    // A locked keychain or a full disk: the app works on without a copy.
    const keep = () => void keepCopy().catch(() => undefined)
    keep()
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && keep())
    return () => subscription.remove()
  }, [signedIn])
}
