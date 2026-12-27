import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { RunAgainButton } from '@/components/app-admin/RunAgainButton'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { ListTable } from '@/components/app/ListTable'
import { RunProgress } from '@/components/app/RunProgress'
import { StopRunButton } from '@/components/app/StopRunButton'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { buttonVariants } from '@/components/base/button'
import { TableBody, TableCell, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeTaskRuns } from '@/lib/access'
import { runFiles } from '@/lib/runFiles'
import { runDuration } from '@/lib/scheduledTasks'
import { serverApi } from '@/lib/serverApi'
import { isUnfinished, runState, startedFrom } from '@/lib/taskRuns'

function Block({ children }: { children: string }) {
  return (
    <pre className="overflow-auto border border-border bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
      {children}
    </pre>
  )
}

/** One run: who or what started it, what it was given, how far it is, and what came of it. */
export default async function TaskRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeTaskRuns(me)) notFound()
  const { data: run } = await api.taskRun(id)
  if (!run) notFound()
  const [{ data: task }, { data: sent }] = await Promise.all([
    api.task(run.task_name),
    api.taskRuns({ parent: run.task_id }),
  ])
  const children = sent?.results ?? []
  const { t, i18n } = await sUseTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'medium' })
  const at = (moment: string) => when.format(new Date(moment))
  const state = runState(run.state, t)
  const title = task?.title || run.task_name
  const took = runDuration(
    { last_started_at: run.started_at, last_finished_at: run.finished_at, last_outcome: null },
    i18n.language
  )
  const back = { href: '/task-runs', label: t('auth:taskRunsBack') }
  const file = await runFiles()

  return (
    <AdminPage
      title={title}
      description={task?.description}
      back={back}
      badge={<Badge variant={state.variant}>{state.label}</Badge>}
      actions={
        <>
          {run.has_file && run.may.includes('download') && (
            <a href={file(run.id)} className={buttonVariants({ size: 'sm' })}>
              {t('auth:taskRunsDownload')}
            </a>
          )}
          {run.may.includes('cancel') && <StopRunButton id={run.id} />}
          {run.may.includes('run_again') && <RunAgainButton id={run.id} />}
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <RunProgress run={run} label={title} t={t} />
          {isUnfinished(run) && run.cancel_asked_at && (
            <p role="status" className="text-sm text-muted-foreground">
              {t('auth:taskRunsStopping')}
            </p>
          )}
          {run.error && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm text-muted-foreground">{t('auth:taskRunsErrorTitle')}</h2>
              <Block>{run.error}</Block>
            </section>
          )}
          <section className="flex flex-col gap-2">
            <h2 className="text-sm text-muted-foreground">{t('auth:taskRunsInput')}</h2>
            {run.input_hidden ? (
              <p className="text-sm">{t('auth:taskRunsInputHidden')}</p>
            ) : (
              <Block>{JSON.stringify(run.input, null, 2)}</Block>
            )}
          </section>
          {run.result !== null && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm text-muted-foreground">{t('auth:taskRunsResult')}</h2>
              <Block>{JSON.stringify(run.result, null, 2)}</Block>
            </section>
          )}
          {children.length > 0 && (
            <TablePanel title={t('auth:taskRunsSent')}>
              <ListTable rows={children.length} empty="">
                <TableBody>
                  {children.map((child) => {
                    const childState = runState(child.state, t)
                    return (
                      <TableRow key={child.id}>
                        <TableCell>
                          <Link href={`/task-runs/${child.id}`} className="font-medium hover:underline">
                            {child.task_name}
                          </Link>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={childState.variant}>{childState.label}</Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </ListTable>
            </TablePanel>
          )}
        </div>
        <DetailPanel>
          <DetailRow label={t('auth:taskRunsColumnStartedBy')}>
            {run.person_id ? (
              <Link href={`/people/${run.person_id}`} className="hover:underline">
                {run.person_name}
              </Link>
            ) : (
              t('auth:taskRunsNobody')
            )}
          </DetailRow>
          {run.impersonator_id && (
            <DetailRow label={t('auth:taskRunsImpersonator')}>
              <Link href={`/people/${run.impersonator_id}`} className="hover:underline">
                {run.impersonator_name}
              </Link>
            </DetailRow>
          )}
          <DetailRow label={t('auth:taskRunsColumnFrom')}>
            {run.parent_id ? (
              <Link href={`/task-runs/${run.parent_id}`} className="hover:underline">
                {startedFrom(run.via, t)}
              </Link>
            ) : (
              startedFrom(run.via, t)
            )}
          </DetailRow>
          {run.queued_at && <DetailRow label={t('auth:taskRunsQueuedAt')}>{at(run.queued_at)}</DetailRow>}
          {run.started_at && <DetailRow label={t('auth:taskRunsStartedAt')}>{at(run.started_at)}</DetailRow>}
          {run.finished_at && <DetailRow label={t('auth:taskRunsFinishedAt')}>{at(run.finished_at)}</DetailRow>}
          {took && <DetailRow label={t('auth:taskRunsTook')}>{took}</DetailRow>}
          {run.attempts > 1 && <DetailRow label={t('auth:taskRunsAttempts')}>{run.attempts}</DetailRow>}
          {run.has_file && (
            <DetailRow label={t('auth:taskRunsFileUntil')}>
              {run.file_expires_at ? at(run.file_expires_at) : t('auth:taskRunsFileForGood')}
            </DetailRow>
          )}
          <DetailRow label={t('auth:scheduledTasksRunsAs')}>
            <Link href={`/tasks/${encodeURIComponent(run.task_name)}`} className="font-mono text-2xs break-all">
              {run.task_name}
            </Link>
          </DetailRow>
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
