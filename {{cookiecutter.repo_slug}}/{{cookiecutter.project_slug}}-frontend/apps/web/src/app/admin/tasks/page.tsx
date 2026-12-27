import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeTaskRuns } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'
import { logLabel, periodLabel } from '@/lib/taskRuns'

/** Every task there is: which of its runs are written down, for how long, and the way to start one by hand. */
export default async function TasksPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeTaskRuns(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const { data } = await api.tasks()
  const tasks = data ?? []

  return (
    <AdminPage title={t('auth:tasksTitle')} description={t('auth:tasksHint')}>
      <TablePanel title={t('auth:tasksTitle')}>
        <ListTable rows={tasks.length} empty={t('auth:tasksEmpty')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:adminColumnTask')}</TableHead>
              <TableHead>{t('auth:tasksLog')}</TableHead>
              <TableHead>{t('auth:tasksKeepRuns')}</TableHead>
              <TableHead>
                <span className="sr-only">{t('auth:taskRunsTitle')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.map((task) => (
              <TableRow key={task.name}>
                <TableCell className="whitespace-normal">
                  <Link href={`/tasks/${encodeURIComponent(task.name)}`} className="font-medium hover:underline">
                    {task.title || task.name}
                  </Link>
                  {task.description && <p className="text-xs text-muted-foreground">{task.description}</p>}
                </TableCell>
                <TableCell>{logLabel(task.log.effective, t)}</TableCell>
                <TableCell>
                  {task.keep_runs_for && periodLabel(task.keep_runs_for.effective, t, i18n.language)}
                </TableCell>
                <TableCell className="text-right">
                  <Link href={`/task-runs?task=${encodeURIComponent(task.name)}`} className="hover:underline">
                    {t('auth:tasksItsRuns')}
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
    </AdminPage>
  )
}
