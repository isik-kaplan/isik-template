import type { Translate } from '@/i18n/config'
import { inUnits, runDuration, runFlag, scheduleLabel, wasMoved } from '@/lib/scheduledTasks'

import { describe, expect, it } from 'vitest'

// The key and what it was given, so a test sees the count as well as the unit.
const withOptions = ((key: string, options: object) => `${key} ${JSON.stringify(options)}`) as unknown as Translate

describe('scheduleLabel', () => {
  it.each([
    [{ every: null, crontab: '30 4 * * *' }, 'auth:scheduledTasksAtCrontab {"crontab":"30 4 * * *"}'],
    [{ every: 172800, crontab: null }, 'auth:scheduledTasksEveryDays {"count":2}'],
    [{ every: 3600, crontab: null }, 'auth:scheduledTasksEveryHours {"count":1}'],
    [{ every: 5400, crontab: null }, 'auth:scheduledTasksEveryMinutes {"count":90}'],
    [{ every: 10, crontab: null }, 'auth:scheduledTasksEverySeconds {"count":10}'],
  ])('words %j in its largest whole unit', (schedule, expected) => {
    expect(scheduleLabel(schedule, withOptions)).toBe(expected)
  })
})

describe('inUnits', () => {
  it.each([
    [null, 1, 'days'],
    [90, 90, 'seconds'],
    [120, 2, 'minutes'],
    [7200, 2, 'hours'],
    [172800, 2, 'days'],
  ])('reads %s seconds as %s %s', (every, amount, unit) => {
    expect(inUnits(every)).toMatchObject({ amount, unit: { name: unit } })
  })
})

describe('wasMoved', () => {
  const at = (every: number | null, crontab: string | null) => ({ every, crontab, paused: false, on_restart: null })

  it.each([
    [at(null, '0 3 * * *'), at(null, '0 3 * * *'), false],
    [at(null, '0 3 * * *'), at(null, '15 2 * * *'), true],
    [at(3600, null), at(60, null), true],
    [at(3600, null), at(null, '0 * * * *'), true],
  ])('tells a schedule staff moved from the one its code declares', (code, effective, moved) => {
    expect(wasMoved({ code, effective })).toBe(moved)
  })
})

const START = '2026-12-07T04:30:00Z'
const ran = (seconds: number | null, outcome: string | null = 'succeeded', started: string | null = START) => ({
  last_started_at: started,
  last_finished_at: seconds === null ? null : new Date(Date.parse(START) + seconds * 1000).toISOString(),
  last_outcome: outcome as never,
})

describe('runDuration', () => {
  it.each([
    [0.42, '0.4 sec'],
    [0, '0 sec'],
    [9.96, '10 sec'],
    [12.4, '12 sec'],
    [59.6, '1 min'],
    [60, '1 min'],
    [192, '3 min 12 sec'],
    [3599, '59 min 59 sec'],
    [3600, '1 hr'],
    [3840, '1 hr 4 min'],
    [7210, '2 hr'],
    [7230, '2 hr 1 min'],
  ])('words %s seconds as %j', (seconds, expected) => {
    expect(runDuration(ran(seconds), 'en')).toBe(expected)
  })

  it("speaks the reader's language", () => {
    expect(runDuration(ran(192), 'tr')).toBe('3 dk. 12 sn.')
  })

  it('has none for a run with no end, or none started, and never goes below nothing', () => {
    expect(runDuration(ran(null), 'en')).toBeNull()
    expect(runDuration(ran(5, 'succeeded', null), 'en')).toBeNull()
    expect(runDuration(ran(-3), 'en')).toBe('0 sec')
  })
})

describe('runFlag', () => {
  const t = ((key: string) => key) as unknown as Translate

  it.each([
    [ran(1, 'failed'), { label: 'auth:scheduledTasksOutcomeFailed', failed: true }],
    [ran(1, 'rejected'), { label: 'auth:scheduledTasksOutcomeRejected', failed: true }],
    [ran(1, 'retried'), { label: 'auth:scheduledTasksOutcomeRetried', failed: false }],
    [ran(1, 'ignored'), { label: 'auth:scheduledTasksOutcomeIgnored', failed: false }],
    // Started and never ended: still going, or its worker died - either way not a result yet.
    [ran(null, null), { label: 'auth:scheduledTasksNotFinished', failed: false }],
  ])('flags %j', (run, expected) => {
    expect(runFlag(run, t)).toEqual(expected)
  })

  it('says nothing of a run that went well, or of none at all', () => {
    expect(runFlag(ran(1), t)).toBeNull()
    expect(runFlag(ran(null, null, null), t)).toBeNull()
  })
})
