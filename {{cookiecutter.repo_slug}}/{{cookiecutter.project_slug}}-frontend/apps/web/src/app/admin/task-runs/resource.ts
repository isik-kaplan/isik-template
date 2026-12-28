import { resource } from '@/components/app-admin/pages/resource'

import { maySeeTaskRuns } from '@/lib/access'

export const taskRuns = resource({
  list: 'taskRuns',
  one: (api, id) => api.taskRun(id),
  path: '/task-runs',
  see: maySeeTaskRuns,
  words: (t) => ({
    title: t('auth:taskRunsTitle'),
    hint: t('auth:taskRunsHint'),
    empty: t('auth:taskRunsEmpty'),
    noMatches: t('auth:taskRunsNoMatches'),
    search: t('auth:taskRunsSearchPlaceholder'),
    back: t('auth:taskRunsBack'),
  }),
})
