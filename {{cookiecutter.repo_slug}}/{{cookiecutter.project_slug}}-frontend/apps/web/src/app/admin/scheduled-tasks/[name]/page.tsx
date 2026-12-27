import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { ScheduleEditor } from '@/components/app-admin/ScheduleEditor'
import { ScheduledTaskActions } from '@/components/app-admin/ScheduledTaskActions'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { sUseTranslation } from '@/i18n'
import { mayRunScheduledTasks, maySeeScheduledTasks } from '@/lib/access'
import { scheduleLabel } from '@/lib/scheduledTasks'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One scheduled task: what it does, when it runs, and who paused, moved or ran it, newest first. */
export default async function ScheduledTaskPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeScheduledTasks(me)) notFound()
  const [{ data: task, response }, { data: history }] = await Promise.all([
    api.scheduledTask(name),
    api.scheduledTaskHistory(name),
  ])
  if (!task) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const back = { href: '/scheduled-tasks', label: t('auth:scheduledTasksBack') }
  const actions = {
    insert: t('auth:adminHistoryInsert'),
    update: t('auth:adminHistoryUpdate'),
    delete: t('auth:adminHistoryDelete'),
  }

  return (
    <AdminPage
      title={task.title ?? task.name}
      description={task.description ?? undefined}
      back={back}
      actions={
        mayRunScheduledTasks(me) && (
          <>
            {task.may.includes('reschedule') && <ScheduleEditor task={task} etag={etagOf(response)} />}
            <ScheduledTaskActions task={task} />
          </>
        )
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <HistoryTable
            events={history?.results ?? []}
            title={t('auth:adminHistoryTitle')}
            empty={t('auth:adminHistoryEmpty')}
            actions={actions}
            language={i18n.language}
          />
          {task.last_error && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm text-muted-foreground">{t('auth:scheduledTasksLastError')}</h2>
              <pre className="max-h-48 overflow-auto border border-border bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
                {task.last_error}
              </pre>
            </section>
          )}
        </div>
        <DetailPanel>
          <DetailRow label={t('auth:scheduledTasksRunsAs')}>
            <span className="font-mono text-2xs break-all">{task.name}</span>
          </DetailRow>
          <DetailRow label={t('auth:adminColumnSchedule')}>
            {scheduleLabel(task.effective, t)}
            {task.effective.paused && ` · ${t('auth:scheduledTasksPausedBadge')}`}
          </DetailRow>
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
