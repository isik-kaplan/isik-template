import type { Translate } from '@/i18n/config'
import { HERE } from '@/lib/when'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Export = ApiType<'DataExport'>

/** Whether it is still on its way: asked for, or being written. */
export function isBeingPrepared({ status }: Export): boolean {
  return status === 'queued' || status === 'building'
}

/** How somebody's last copy stands, for staff: a line, and the moment it names (components/app/When.tsx). */
export function standingOf(latest: Export | null, t: Translate): { said: string; at?: string } {
  if (!latest) return { said: t('auth:personExportNone') }
  if (isBeingPrepared(latest)) return { said: t('auth:personExportPreparing') }
  const at = latest.created_at
  if (latest.status === 'failed') return { said: t('auth:personExportFailed', { when: HERE }), at }
  if (latest.status === 'expired') return { said: t('auth:personExportExpired', { when: HERE }), at }
  return { said: t('auth:personExportReady', { until: HERE }), at: latest.expires_at as string }
}
