import { kind } from '@/components/app-admin/pages/resource'

import { maySeeTaskRuns } from '@/lib/access'

export const tasks = kind({
  one: (api, name) => api.task(name),
  path: '/tasks',
  see: maySeeTaskRuns,
  named: (task) => task.title || task.name,
  words: (t) => ({ back: t('auth:tasksBack') }),
})
