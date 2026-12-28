import { listPage } from '@/components/app-admin/pages/listPage'
import { KeepFresh } from '@/components/app/KeepFresh'

import { RUN_STATES, STARTED_FROM, isUnfinished, runState, startedFrom } from '@/lib/taskRuns'

import { taskRuns } from './resource'

/** What ran in the background, newest first: which task, who or what started it, and what became of it. */
export default listPage(taskRuns, {
  // Each task's title by its name.
  load: async ({ api }): Promise<Record<string, string>> => {
    const { data: tasks } = await api.tasks()
    return Object.fromEntries((tasks ?? []).map((task) => [task.name, task.title || task.name]))
  },
  above: ({ rows }) => rows.some(isUnfinished) && <KeepFresh />,
  filters: (by, { t, more: titles }) => [
    by.search(),
    by.one({
      name: 'task',
      label: t('auth:adminColumnTask'),
      anyLabel: t('auth:taskRunsAnyTask'),
      options: Object.entries(titles).map(([value, label]) => ({ value, label })),
    }),
    by.one({
      name: 'state',
      label: t('auth:taskRunsColumnState'),
      anyLabel: t('auth:taskRunsAnyState'),
      options: RUN_STATES.map((state) => ({ value: state, label: runState(state, t).label })),
    }),
    by.one({
      name: 'via',
      label: t('auth:taskRunsColumnFrom'),
      anyLabel: t('auth:taskRunsFromAnywhere'),
      options: STARTED_FROM.map((via) => ({ value: via, label: startedFrom(via, t) })),
    }),
    by.person('person', t('auth:taskRunsColumnStartedBy')),
    by.date({ name: 'queued_from', label: t('auth:taskRunsQueuedFrom') }),
    by.date({ name: 'queued_until', label: t('auth:taskRunsQueuedUntil') }),
  ],
  fields: (show, { t, more: titles }) => [
    show.own(({ task_name }) => titles[task_name] ?? task_name, t('auth:adminColumnTask'), { wrap: true }),
    show.moment(({ queued_at, started_at }) => queued_at ?? started_at, t('auth:taskRunsColumnWhen')),
    show.person(({ person_id: id, person_name: name }) => ({ id, name }), t('auth:taskRunsColumnStartedBy'), {
      nobody: <span className="text-muted-foreground">{t('auth:taskRunsNobody')}</span>,
    }),
    show.text(({ via }) => startedFrom(via, t), t('auth:taskRunsColumnFrom')),
    show.badge(({ state }) => runState(state, t), t('auth:taskRunsColumnState')),
  ],
})
