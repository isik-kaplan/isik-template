import { useTranslation } from '@/lib/i18n'

import { router, useLocalSearchParams } from 'expo-router'

/** The day the account goes, off the address the app was sent to, and the way to keep it: signing back in. */
export function useDeletionScheduled() {
  const { i18n } = useTranslation()
  const { on } = useLocalSearchParams<{ on?: string }>()
  // String(undefined) reads as no date at all, like any other text that is not one.
  const date = new Date(String(on))

  return {
    /** Spelled out in the reader's language; null when the address holds no date. */
    day: Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(i18n.language, { dateStyle: 'long' }),
    signIn: () => router.replace('/login'),
  }
}
