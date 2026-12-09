import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Schedule = Pick<ApiType<'State'>, 'every' | 'crontab'>

/** How often a task runs, in the largest whole unit. Spelled out per unit: i18next-parser only finds a literal key. */
export function scheduleLabel({ every, crontab }: Schedule, t: Translate): string {
  // A task runs every so often or at a crontab: without the one, it has the other.
  if (every === null) return t('auth:scheduledTasksAtCrontab', { crontab })
  if (every % 86400 === 0) return t('auth:scheduledTasksEveryDays', { count: every / 86400 })
  if (every % 3600 === 0) return t('auth:scheduledTasksEveryHours', { count: every / 3600 })
  if (every % 60 === 0) return t('auth:scheduledTasksEveryMinutes', { count: every / 60 })
  return t('auth:scheduledTasksEverySeconds', { count: every })
}

/** The units a schedule is given in, largest last. Spelled out per unit: i18next-parser only finds a literal key. */
export const UNITS = [
  { name: 'seconds', seconds: 1, label: 'auth:scheduledTasksUnitSeconds' },
  { name: 'minutes', seconds: 60, label: 'auth:scheduledTasksUnitMinutes' },
  { name: 'hours', seconds: 3600, label: 'auth:scheduledTasksUnitHours' },
  { name: 'days', seconds: 86400, label: 'auth:scheduledTasksUnitDays' },
] as const

export type Unit = (typeof UNITS)[number]

/** Seconds as a whole number of the largest unit they divide into; a crontab, none, opens on a day. */
export function inUnits(every: number | null): { amount: number; unit: Unit } {
  if (every === null) return { amount: 1, unit: UNITS[3] }
  const unit = [...UNITS].reverse().find((each) => every % each.seconds === 0)!
  return { amount: every / unit.seconds, unit }
}

/** Whether staff moved the task off the schedule its code declares. */
export function wasMoved({ code, effective }: Pick<ApiType<'ScheduledTask'>, 'code' | 'effective'>): boolean {
  return code.every !== effective.every || code.crontab !== effective.crontab
}

type Run = Pick<ApiType<'ScheduledTask'>, 'last_started_at' | 'last_finished_at' | 'last_outcome'>

/** How long the last run took, in the reader's language - 0.4 s, 12 s, 3 min 12 s, 1 hr 4 min - or null while it has
 *  no end: it is still going, or its worker died. */
export function runDuration({ last_started_at, last_finished_at }: Run, language: string): string | null {
  if (!last_started_at || !last_finished_at) return null
  const seconds = Math.max(0, (Date.parse(last_finished_at) - Date.parse(last_started_at)) / 1000)
  const unit = (unit: 'second' | 'minute' | 'hour', amount: number, digits = 0) =>
    new Intl.NumberFormat(language, {
      style: 'unit',
      unit,
      unitDisplay: 'short',
      maximumFractionDigits: digits,
    }).format(amount)
  if (seconds < 9.95) return unit('second', seconds, 1)
  // Whole seconds from here, and whole minutes past an hour, rounded before they are split so 59.6 s is 1 min.
  const whole = Math.round(seconds)
  const pair = (big: string, small: string | 0) => [big, small].filter(Boolean).join(' ')
  if (whole < 60) return unit('second', whole)
  if (whole < 3600) return pair(unit('minute', Math.floor(whole / 60)), whole % 60 && unit('second', whole % 60))
  const minutes = Math.round(whole / 60)
  return pair(unit('hour', Math.floor(minutes / 60)), minutes % 60 && unit('minute', minutes % 60))
}

/** What to flag about the last run, if anything: a run that went well says so by its duration alone. Spelled out per
 *  outcome: i18next-parser only finds a literal key. */
export function runFlag(run: Run, t: Translate): { label: string; failed: boolean } | null {
  if (run.last_started_at && !run.last_finished_at) return { label: t('auth:scheduledTasksNotFinished'), failed: false }
  if (run.last_outcome === 'failed') return { label: t('auth:scheduledTasksOutcomeFailed'), failed: true }
  if (run.last_outcome === 'rejected') return { label: t('auth:scheduledTasksOutcomeRejected'), failed: true }
  if (run.last_outcome === 'retried') return { label: t('auth:scheduledTasksOutcomeRetried'), failed: false }
  if (run.last_outcome === 'ignored') return { label: t('auth:scheduledTasksOutcomeIgnored'), failed: false }
  return null
}
