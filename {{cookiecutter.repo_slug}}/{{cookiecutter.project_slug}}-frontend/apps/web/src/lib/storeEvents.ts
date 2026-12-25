import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Outcome = ApiType<'StoreEvent'>['outcome']

export const OUTCOMES: Outcome[] = ['handled', 'waiting', 'failed']

/** What became of an event, and the badge it wears. */
export function outcomeOf(outcome: Outcome, t: Translate) {
  if (outcome === 'failed') return { label: t('auth:storeEventsFailed'), variant: 'destructive' as const }
  if (outcome === 'waiting') return { label: t('auth:storeEventsWaiting'), variant: 'outline' as const }
  return { label: t('auth:storeEventsHandled'), variant: 'secondary' as const }
}
