import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ScheduledTaskAbout } from '@/components/app-admin/ScheduledTaskAbout'
import { ScheduledTaskActions } from '@/components/app-admin/ScheduledTaskActions'
import { ScheduledTasksBulkActions } from '@/components/app-admin/ScheduledTasksBulkActions'
import { BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import type { Translate } from '@/i18n/config'
import { mayRunScheduledTasks, maySeeScheduledTasks } from '@/lib/access'
import { runDuration, runFlag, scheduleLabel, wasMoved } from '@/lib/scheduledTasks'
import { serverApi } from '@/lib/serverApi'

import { type ApiType, etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** What the scheduler runs and when: staff see it, holders of the permission pause, resume or run each as allowed. */
export default async function ScheduledTasksPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeScheduledTasks(me)) notFound()
  const mayRun = mayRunScheduledTasks(me)
  const { t, i18n } = await sUseTranslation(['auth'])
  const { data } = await api.scheduledTasks()
  const tasks = data?.results ?? []
  // A schedule change is made against the task's version, which only its own page answers with.
  const etags = Object.fromEntries(
    await Promise.all(
      tasks
        .filter((task) => mayRun && task.may.includes('reschedule'))
        .map(async (task) => [task.name, etagOf((await api.scheduledTask(task.name)).response)])
    )
  )
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  // Only tasks a bulk action can reach are picked: pausing, resuming or running them now.
  const actable = tasks.filter((task) => task.may.some((act) => act === 'pause' || act === 'run_now'))
  const may = Object.fromEntries(actable.map((task) => [task.name, task.may]))

  return (
    <AdminPage title={t('auth:scheduledTasksTitle')} description={t('auth:scheduledTasksHint')}>
      <TablePanel title={t('auth:scheduledTasksTitle')}>
        <BulkSelection ids={actable.map((task) => task.name)}>
          <ScheduledTasksBulkActions may={may} />
          <ListTable rows={tasks.length} empty={t('auth:scheduledTasksEmpty')}>
            <TableHeader>
              <TableRow>
                {mayRun && (
                  <TableHead className="w-8">
                    <SelectAllBox label={t('auth:adminSelectAll')} />
                  </TableHead>
                )}
                <TableHead>{t('auth:adminColumnTask')}</TableHead>
                <TableHead>{t('auth:adminColumnSchedule')}</TableHead>
                <TableHead>{t('auth:adminColumnLastRun')}</TableHead>
                {mayRun && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.map((task) => (
                <TableRow key={task.name}>
                  {mayRun && (
                    <TableCell>
                      {task.name in may && (
                        <RowBox id={task.name} label={t('auth:adminSelectRow', { name: task.name })} />
                      )}
                    </TableCell>
                  )}
                  <TableCell className="whitespace-normal">
                    <ScheduledTaskAbout task={task} />
                  </TableCell>
                  <TableCell>
                    {scheduleLabel(task.effective, t)}
                    {task.effective.paused && ` · ${t('auth:scheduledTasksPausedBadge')}`}
                    {wasMoved(task) && (
                      <span className="block text-muted-foreground">
                        {t('auth:scheduledTasksMovedFrom', { schedule: scheduleLabel(task.code, t) })}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <LastRun task={task} when={when} t={t} language={i18n.language} />
                  </TableCell>
                  {mayRun && (
                    <TableCell className="text-right">
                      <ScheduledTaskActions task={task} etag={etags[task.name]} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        </BulkSelection>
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
  task: ApiType<'ScheduledTask'>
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
