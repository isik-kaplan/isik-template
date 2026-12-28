'use client'

import { bulkActs } from '@/components/app/act'

import { eachOf } from '@/lib/bulkAct'

type May = Record<string, string[]>

const letting = (act: string, names: string[], may: May) => names.filter((name) => may[name]?.includes(act))

/** Pausing, resuming or running the picked tasks now, each only where its declaration lets staff: `may` names what. */
export const ScheduledTasksBulkActions = bulkActs<{ may: May }>([
  {
    name: 'scheduled-tasks:pause-picked',
    destructive: true,
    call: (api, ids, { key }, { may }) =>
      eachOf(letting('pause', ids, may), key, (task, itsKey) => api.pauseScheduledTask(task, itsKey)),
    words: (t) => ({
      label: t('auth:scheduledTasksPause'),
      title: t('auth:scheduledTasksPauseTitle'),
      hint: t('auth:scheduledTasksPauseHint'),
      done: t('auth:scheduledTasksPaused'),
      failed: t('auth:scheduledTasksBulkError'),
    }),
  },
  {
    name: 'scheduled-tasks:resume-picked',
    call: (api, ids, { key }, { may }) =>
      eachOf(letting('pause', ids, may), key, (task, itsKey) => api.resumeScheduledTask(task, itsKey)),
    words: (t) => ({
      label: t('auth:scheduledTasksResume'),
      title: t('auth:scheduledTasksResumeTitle'),
      hint: t('auth:scheduledTasksResumeHint'),
      done: t('auth:scheduledTasksResumed'),
      failed: t('auth:scheduledTasksBulkError'),
    }),
  },
  {
    name: 'scheduled-tasks:run-picked',
    call: (api, ids, { key }, { may }) =>
      eachOf(letting('run_now', ids, may), key, (task, itsKey) => api.runScheduledTask(task, itsKey)),
    words: (t) => ({
      label: t('auth:scheduledTasksRunNow'),
      title: t('auth:scheduledTasksRunTitle'),
      hint: t('auth:scheduledTasksRunHint'),
      done: t('auth:scheduledTasksStarted'),
      failed: t('auth:scheduledTasksBulkError'),
    }),
  },
])
