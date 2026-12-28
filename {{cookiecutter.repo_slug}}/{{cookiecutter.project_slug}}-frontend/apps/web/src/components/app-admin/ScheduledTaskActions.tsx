'use client'

import { act } from '@/components/app/act'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

const PauseTask = act({
  name: 'scheduled-tasks:pause',
  call: (api, { task, paused }: { task: string; paused: boolean }, { key }) =>
    paused ? api.resumeScheduledTask(task, key) : api.pauseScheduledTask(task, key),
  words: (t, { paused }) => ({
    label: paused ? t('auth:scheduledTasksResume') : t('auth:scheduledTasksPause'),
    done: t('auth:scheduledTasksChanged'),
    failed: t('auth:scheduledTasksChangeError'),
  }),
})

const RunTask = act({
  name: 'scheduled-tasks:run',
  call: (api, { task }: { task: string }, { key }) => api.runScheduledTask(task, key),
  words: (t) => ({
    label: t('auth:scheduledTasksRunNow'),
    done: t('auth:scheduledTasksChanged'),
    failed: t('auth:scheduledTasksChangeError'),
  }),
})

/** Pause or resume a task, or run it now - each only where its declaration lets staff. */
export function ScheduledTaskActions({ task }: { task: ApiType<'ScheduledTask'> }) {
  return (
    <>
      {task.may.includes('pause') && <PauseTask task={task.name} paused={task.effective.paused} />}
      {task.may.includes('run_now') && <RunTask task={task.name} />}
    </>
  )
}
