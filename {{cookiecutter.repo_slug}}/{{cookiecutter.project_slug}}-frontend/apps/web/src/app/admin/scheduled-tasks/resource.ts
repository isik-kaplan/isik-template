import { kind } from '@/components/app-admin/pages/resource'

import { maySeeScheduledTasks } from '@/lib/access'

export const scheduledTasks = kind({
  one: (api, name) => api.scheduledTask(name),
  path: '/scheduled-tasks',
  see: maySeeScheduledTasks,
  named: (task) => task.title ?? task.name,
  words: (t) => ({ back: t('auth:scheduledTasksBack') }),
})
