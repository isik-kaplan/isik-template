import { AdminPage } from '@/components/app-admin/AdminPage'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { RowLink } from '@/components/app-admin/pages/fields'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'

import { logLabel, periodLabel } from '@/lib/taskRuns'

import { tasks } from './resource'

/** Every task there is: which of its runs are written down, for how long, and the way to start one by hand. */
export default async function TasksPage() {
  const { api, t, language } = await visit(tasks.see)
  const { data } = await api.tasks()

  return (
    <AdminPage title={t('auth:tasksTitle')} description={t('auth:tasksHint')}>
      <TablePanel title={t('auth:tasksTitle')}>
        <RowTable
          rows={data ?? []}
          keyOf={(task) => task.name}
          empty={t('auth:tasksEmpty')}
          fields={[
            {
              label: t('auth:adminColumnTask'),
              className: 'whitespace-normal',
              cell: (task) => (
                <>
                  <RowLink strong href={`/tasks/${encodeURIComponent(task.name)}`}>
                    {tasks.named(task)}
                  </RowLink>
                  {task.description && <p className="text-xs text-muted-foreground">{task.description}</p>}
                </>
              ),
            },
            { label: t('auth:tasksLog'), cell: (task) => logLabel(task.log.effective, t) },
            {
              label: t('auth:tasksKeepRuns'),
              cell: (task) => task.keep_runs_for && periodLabel(task.keep_runs_for.effective, t, language),
            },
            {
              label: <span className="sr-only">{t('auth:taskRunsTitle')}</span>,
              className: 'text-right',
              cell: (task) => (
                <RowLink href={`/task-runs?task=${encodeURIComponent(task.name)}`}>{t('auth:tasksItsRuns')}</RowLink>
              ),
            },
          ]}
          t={t}
        />
      </TablePanel>
    </AdminPage>
  )
}
