import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { StartTaskForm } from '@/components/app-admin/StartTaskForm'
import { TaskSettingsForm } from '@/components/app-admin/TaskSettingsForm'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { buttonVariants } from '@/components/base/button'

import { sUseTranslation } from '@/i18n'
import { maySeeTaskRuns } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'
import { logLabel, periodLabel } from '@/lib/taskRuns'

/** One task: what it does, what is kept of its runs, and starting it by hand where that's allowed. */
export default async function TaskPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeTaskRuns(me)) notFound()
  const { data: task } = await api.task(name)
  if (!task) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const back = { href: '/tasks', label: t('auth:tasksBack') }

  return (
    <AdminPage
      title={task.title || task.name}
      description={task.description}
      back={back}
      actions={
        <Link
          href={`/task-runs?task=${encodeURIComponent(task.name)}`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('auth:tasksItsRuns')}
        </Link>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {task.may_start && <StartTaskForm task={task} />}
          {task.may_configure && <TaskSettingsForm key={JSON.stringify(task)} task={task} />}
          {!task.declared && <p className="text-sm text-muted-foreground">{t('auth:tasksUndeclared')}</p>}
        </div>
        <DetailPanel>
          <DetailRow label={t('auth:scheduledTasksRunsAs')}>
            <span className="font-mono text-2xs break-all">{task.name}</span>
          </DetailRow>
          <DetailRow label={t('auth:tasksLog')}>{logLabel(task.log.effective, t)}</DetailRow>
          {task.keep_runs_for && (
            <DetailRow label={t('auth:tasksKeepRuns')}>
              {periodLabel(task.keep_runs_for.effective, t, i18n.language)}
            </DetailRow>
          )}
          {task.files && task.keep_files_for && (
            <DetailRow label={t('auth:tasksKeepFiles')}>
              {periodLabel(task.keep_files_for.effective, t, i18n.language)}
            </DetailRow>
          )}
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
