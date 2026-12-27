import { i18next } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { RUN_STATES, STARTED_FROM, isUnfinished, logLabel, periodLabel, runState, startedFrom } from '@/lib/taskRuns'

import { describe, expect, it } from 'vitest'

const t = i18next.t.bind(i18next) as Translate

describe('taskRuns', () => {
  it('names every state, and flags the two that went wrong', () => {
    expect(RUN_STATES.map((state) => runState(state, t).label)).toEqual([
      'Waiting',
      'Running',
      'Waiting to try again',
      'Done',
      'Nothing to do',
      'Failed',
      'Stopped',
      'Lost',
    ])
    expect(RUN_STATES.filter((state) => runState(state, t).variant === 'destructive')).toEqual(['failed', 'lost'])
    expect(RUN_STATES.filter((state) => runState(state, t).variant === 'secondary')).toEqual([
      'succeeded',
      'nothing_done',
    ])
  })

  it('names everywhere a run comes from, and leaves a name of the project as it is', () => {
    expect(STARTED_FROM.map((via) => startedFrom(via, t))).toEqual([
      'The schedule',
      'The admin',
      'The website',
      'The app',
      'The API',
      'Something somebody did',
      'Another task',
      'The code',
    ])
    expect(startedFrom('kiosk', t)).toBe('kiosk')
  })

  it('counts a run without an end as unfinished', () => {
    expect([isUnfinished({ finished_at: null }), isUnfinished({ finished_at: '2026-12-27T01:00:00Z' })]).toEqual([
      true,
      false,
    ])
  })

  it('says how long something is kept in its largest whole unit', () => {
    expect([
      periodLabel('forever', t, 'en'),
      periodLabel(86400, t, 'en'),
      periodLabel(7 * 86400, t, 'en'),
      periodLabel(5400, t, 'en'),
    ]).toEqual(['For good', '1 day', '7 days', '90 minutes'])
  })

  it('says which runs are written down', () => {
    expect((['always', 'when_useful', 'failures', 'never'] as const).map((log) => logLabel(log, t))).toEqual([
      'Every run',
      'Runs that did something or failed',
      'Failed runs only',
      'None',
    ])
  })
})
