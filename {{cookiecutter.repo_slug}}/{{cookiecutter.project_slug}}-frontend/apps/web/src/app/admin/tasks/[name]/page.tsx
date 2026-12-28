import Link from 'next/link'

import { StartTaskForm } from '@/components/app-admin/StartTaskForm'
import { TaskSettingsForm } from '@/components/app-admin/TaskSettingsForm'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { buttonVariants } from '@/components/base/button'

import { logLabel, periodLabel } from '@/lib/taskRuns'

import { tasks } from '../resource'

/** One task: what it does, what is kept of its runs, and starting it by hand where that's allowed. */
export default detailPage(tasks, {
  hint: ({ row }) => row.description,
  actions: ({ t, row }) => (
    <Link
      href={`/task-runs?task=${encodeURIComponent(row.name)}`}
      className={buttonVariants({ variant: 'outline', size: 'sm' })}
    >
      {t('auth:tasksItsRuns')}
    </Link>
  ),
  main: ({ t, row: task }) => (
    <>
      {task.may_start && <StartTaskForm task={task} />}
      {task.may_configure && <TaskSettingsForm key={JSON.stringify(task)} task={task} />}
      {!task.declared && <p className="text-sm text-muted-foreground">{t('auth:tasksUndeclared')}</p>}
    </>
  ),
  fields: (show, { t, language, row: { files, keep_runs_for: runs, keep_files_for: kept } }) => [
    show.code('name', t('auth:scheduledTasksRunsAs')),
    show.text(({ log }) => logLabel(log.effective, t), t('auth:tasksLog')),
    runs && show.text(() => periodLabel(runs.effective, t, language), t('auth:tasksKeepRuns')),
    files && kept && show.text(() => periodLabel(kept.effective, t, language), t('auth:tasksKeepFiles')),
  ],
})
