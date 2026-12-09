import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type Standing = ApiType<'Standing'>

export const STANDINGS: Standing[] = ['parked', 'active', 'paused']

/** What an endpoint's standing reads as, and the badge it wears: parked is the one somebody has to act on. */
export function standingOf(standing: Standing, t: Translate) {
  if (standing === 'parked') return { variant: 'destructive' as const, label: t('auth:staffWebhooksParked') }
  if (standing === 'active') return { variant: 'default' as const, label: t('auth:webhooksActive') }
  return { variant: 'secondary' as const, label: t('auth:webhooksPaused') }
}

/** The kinds an endpoint is sent, each with its variant when it names one. */
export function kindsOf(endpoint: ApiType<'StaffWebhookEndpoint'>): string[] {
  return (endpoint.kinds ?? []).map(({ kind, variant }) => (variant ? `${kind}:${variant}` : kind))
}
