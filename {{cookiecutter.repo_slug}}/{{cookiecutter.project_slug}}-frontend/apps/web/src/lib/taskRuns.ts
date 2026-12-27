import type { Translate } from '@/i18n/config'
import { inUnits } from '@/lib/scheduledTasks'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Run = ApiType<'TaskRun'>

export const RUN_STATES: Run['state'][] = [
  'queued',
  'running',
  'retrying',
  'succeeded',
  'nothing_done',
  'failed',
  'cancelled',
  'lost',
]
export const STARTED_FROM = ['schedule', 'admin', 'website', 'app', 'api', 'request', 'task', 'code'] as const

/** Whether it may still change: queued, running, or waiting to be tried again. */
export function isUnfinished({ finished_at }: Pick<Run, 'finished_at'>): boolean {
  return finished_at === null
}

/** A run's state, and the badge it wears. Spelled out per state: key extraction only finds a literal key. */
export function runState(state: Run['state'], t: Translate) {
  const states = {
    queued: { label: t('auth:taskRunsQueued'), variant: 'outline' },
    running: { label: t('auth:taskRunsRunning'), variant: 'outline' },
    retrying: { label: t('auth:taskRunsRetrying'), variant: 'outline' },
    succeeded: { label: t('auth:taskRunsSucceeded'), variant: 'secondary' },
    nothing_done: { label: t('auth:taskRunsNothingDone'), variant: 'secondary' },
    failed: { label: t('auth:taskRunsFailed'), variant: 'destructive' },
    cancelled: { label: t('auth:taskRunsCancelled'), variant: 'outline' },
    lost: { label: t('auth:taskRunsLost'), variant: 'destructive' },
  } as const
  return states[state]
}

/** What a run was started from; one a project named itself reads as its name. */
export function startedFrom(via: string, t: Translate): string {
  const from: Record<string, string> = {
    schedule: t('auth:taskRunsFromSchedule'),
    admin: t('auth:taskRunsFromAdmin'),
    website: t('auth:taskRunsFromWebsite'),
    app: t('auth:taskRunsFromApp'),
    api: t('auth:taskRunsFromApi'),
    request: t('auth:taskRunsFromRequest'),
    task: t('auth:taskRunsFromTask'),
    code: t('auth:taskRunsFromCode'),
  }
  return from[via] ?? via
}

/** How long runs or files are kept: a number of seconds, or for good. */
export type Period = number | 'forever'

export function periodLabel(period: Period, t: Translate, language: string): string {
  if (period === 'forever') return t('auth:tasksForever')
  const { amount, unit } = inUnits(period)
  // Intl's units are singular: second, minute, hour, day.
  return new Intl.NumberFormat(language, { style: 'unit', unit: unit.name.slice(0, -1), unitDisplay: 'long' }).format(
    amount
  )
}

/** Which runs are written down. Spelled out per choice: key extraction only finds a literal key. */
export function logLabel(log: ApiType<'TaskRead'>['log']['effective'], t: Translate): string {
  const labels = {
    always: t('auth:tasksLogAlways'),
    when_useful: t('auth:tasksLogWhenUseful'),
    failures: t('auth:tasksLogFailures'),
    never: t('auth:tasksLogNever'),
  }
  return labels[log]
}
