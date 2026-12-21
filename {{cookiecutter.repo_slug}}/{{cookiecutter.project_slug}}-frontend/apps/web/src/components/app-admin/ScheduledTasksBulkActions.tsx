'use client'

import { BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { eachOf, useBulkAct } from '@/lib/bulkAct'

/** Pausing, resuming or running the picked tasks now, each only where its declaration lets staff: `may` names what. */
export function ScheduledTasksBulkActions({ may }: { may: Record<string, string[]> }) {
  const { t } = useClientTranslation(['auth'])
  const allowing = (act: string) => (ids: string[]) => ids.filter((name) => may[name]?.includes(act))
  const api = () => createApi(apiOrigin())
  const failure = t('auth:scheduledTasksBulkError')
  const pause = useBulkAct(
    'scheduled-tasks:pause-picked',
    (ids, key) => eachOf(allowing('pause')(ids), key, (name, each) => api().pauseScheduledTask(name, each)),
    { success: t('auth:scheduledTasksPaused'), failure }
  )
  const resume = useBulkAct(
    'scheduled-tasks:resume-picked',
    (ids, key) => eachOf(allowing('pause')(ids), key, (name, each) => api().resumeScheduledTask(name, each)),
    { success: t('auth:scheduledTasksResumed'), failure }
  )
  const run = useBulkAct(
    'scheduled-tasks:run-picked',
    (ids, key) => eachOf(allowing('run_now')(ids), key, (name, each) => api().runScheduledTask(name, each)),
    { success: t('auth:scheduledTasksStarted'), failure }
  )
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:scheduledTasksPause'),
          confirm: { title: t('auth:scheduledTasksPauseTitle'), description: t('auth:scheduledTasksPauseHint') },
          destructive: true,
          run: pause,
        },
        {
          label: t('auth:scheduledTasksResume'),
          confirm: { title: t('auth:scheduledTasksResumeTitle'), description: t('auth:scheduledTasksResumeHint') },
          run: resume,
        },
        {
          label: t('auth:scheduledTasksRunNow'),
          confirm: { title: t('auth:scheduledTasksRunTitle'), description: t('auth:scheduledTasksRunHint') },
          run: run,
        },
      ]}
    />
  )
}
