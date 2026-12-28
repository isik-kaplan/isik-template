'use client'

import { act } from '@/components/app/act'

/** Stops a run: at once while it waits, and where it next says how far it is once it runs. */
export const StopRunButton = act({
  name: 'task-runs:stop',
  call: (api, { id }: { id: string }, { key }) => api.cancelTaskRun(id, key),
  words: (t) => ({
    label: t('auth:taskRunsStop'),
    done: t('auth:taskRunsStopDone'),
    failed: t('auth:taskRunsStopError'),
  }),
})
