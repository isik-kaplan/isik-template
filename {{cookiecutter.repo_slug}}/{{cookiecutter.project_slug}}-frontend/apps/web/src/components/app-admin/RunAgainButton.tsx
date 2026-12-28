'use client'

import { act } from '@/components/app/act'

/** Starts the run's task again with what it was given, and goes to the new run. */
export const RunAgainButton = act({
  name: 'task-runs:again',
  call: (api, { id }: { id: string }, { key }) => api.runTaskAgain(id, key),
  words: (t) => ({
    label: t('auth:taskRunsAgain'),
    done: t('auth:taskRunsAgainDone'),
    failed: t('auth:taskRunsAgainError'),
  }),
  next: (_, run) => `/task-runs/${run.id}`,
})
