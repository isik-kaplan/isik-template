import { AdminPage } from '@/components/app-admin/AdminPage'
import { ScheduledTaskActions } from '@/components/app-admin/ScheduledTaskActions'
import { ScheduledTasksBulkActions } from '@/components/app-admin/ScheduledTasksBulkActions'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { fieldsFor } from '@/components/app-admin/pages/fields'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'

import type { Translate } from '@/i18n/config'
import { mayRunScheduledTasks } from '@/lib/access'
import { runDuration, runFlag, scheduleLabel, wasMoved } from '@/lib/scheduledTasks'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { scheduledTasks } from './resource'

type Task = ApiType<'ScheduledTask'>

/** What the scheduler runs and when: staff see it, holders of the permission pause, resume or run each as allowed. */
export default async function ScheduledTasksPage() {
  const { api, me, t, language } = await visit(scheduledTasks.see)
  const mayRun = mayRunScheduledTasks(me)
  const tasks = (await api.scheduledTasks()).data?.results ?? []
  const when = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  // Only tasks a bulk action can reach are picked: pausing, resuming or running them now.
  const actable = ({ may }: Task) => may.some((act) => act === 'pause' || act === 'run_now')
  const may = Object.fromEntries(tasks.map((task) => [task.name, task.may]))
  const show = fieldsFor<Task>(language, ({ name }) => `/scheduled-tasks/${encodeURIComponent(name)}`)

  return (
    <AdminPage title={t('auth:scheduledTasksTitle')} description={t('auth:scheduledTasksHint')}>
      <TablePanel title={t('auth:scheduledTasksTitle')}>
        <RowTable
          rows={tasks}
          keyOf={(task) => task.name}
          empty={t('auth:scheduledTasksEmpty')}
          fields={[
            show.own(scheduledTasks.named, t('auth:adminColumnTask'), { wrap: true }),
            {
              label: t('auth:adminColumnSchedule'),
              cell: (task) => (
                <>
                  {scheduleLabel(task.effective, t)}
                  {task.effective.paused && ` · ${t('auth:scheduledTasksPausedBadge')}`}
                  {wasMoved(task) && (
                    <span className="block text-muted-foreground">
                      {t('auth:scheduledTasksMovedFrom', { schedule: scheduleLabel(task.code, t) })}
                    </span>
                  )}
                </>
              ),
            },
            {
              label: t('auth:adminColumnLastRun'),
              cell: (task) => <LastRun task={task} when={when} t={t} language={language} />,
            },
            mayRun && {
              className: 'text-right',
              cell: (task) => (
                <div className="flex justify-end gap-2">
                  <ScheduledTaskActions task={task} />
                </div>
              ),
            },
          ]}
          pick={mayRun && { only: actable, named: ({ name }) => name, acts: <ScheduledTasksBulkActions may={may} /> }}
          t={t}
        />
      </TablePanel>
    </AdminPage>
  )
}

/** When the task last ran - from when a worker took it up, or else when it was sent - how long it took, and a badge
 *  for a run that failed or has no end. */
function LastRun({
  task,
  when,
  t,
  language,
}: {
  task: Task
  when: Intl.DateTimeFormat
  t: Translate
  language: string
}) {
  const at = task.last_started_at ?? task.last_run_at
  if (!at) return t('auth:scheduledTasksNeverRun')
  const took = runDuration(task, language)
  const flag = runFlag(task, t)
  return (
    <div className="flex flex-col gap-0.5">
      <span>{t('auth:scheduledTasksLastRun', { when: when.format(new Date(at)) })}</span>
      {(took || flag) && (
        <span className="flex items-center gap-2 text-muted-foreground">
          {took && t('auth:scheduledTasksTook', { duration: took })}
          {flag && <Badge variant={flag.failed ? 'destructive' : 'outline'}>{flag.label}</Badge>}
        </span>
      )}
    </div>
  )
}
