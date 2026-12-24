import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Export = ApiType<'DataExport'>

/** Whether it is still on its way: asked for, or being written. */
export function isBeingPrepared({ status }: Export): boolean {
  return status === 'queued' || status === 'building'
}

/** How somebody's last copy stands, in a line, for staff. */
export function standingOf(latest: Export | null, t: Translate, when: Intl.DateTimeFormat): string {
  if (!latest) return t('auth:personExportNone')
  if (isBeingPrepared(latest)) return t('auth:personExportPreparing')
  const asked = when.format(new Date(latest.created_at))
  if (latest.status === 'failed') return t('auth:personExportFailed', { when: asked })
  if (latest.status === 'expired') return t('auth:personExportExpired', { when: asked })
  return t('auth:personExportReady', { until: when.format(new Date(latest.expires_at as string)) })
}
