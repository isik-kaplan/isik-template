import { useEffect } from 'react'

import { getApi } from './api'
import { offerLanguages } from './i18n'

/** Asks the server which languages to show; unanswered, every one shipped stays. */
export async function askOfferedLanguages(): Promise<void> {
  const answer = await getApi()
    .languages()
    .catch(() => undefined)
  // No list, as from a backend before this one, offers every one too.
  if (answer?.data?.offered) offerLanguages(answer.data.offered)
}

/** Asks once, as the app starts. */
export function useOfferedLanguages(): void {
  useEffect(() => {
    void askOfferedLanguages()
  }, [])
}
