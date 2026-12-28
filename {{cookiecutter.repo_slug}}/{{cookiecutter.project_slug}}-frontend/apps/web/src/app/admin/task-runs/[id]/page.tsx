import Link from 'next/link'

import { RunAgainButton } from '@/components/app-admin/RunAgainButton'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { RowLink } from '@/components/app-admin/pages/fields'
import { Block } from '@/components/app/Block'
import { RunProgress } from '@/components/app/RunProgress'
import { StopRunButton } from '@/components/app/StopRunButton'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { buttonVariants } from '@/components/base/button'

import type { Translate } from '@/i18n/config'
import { runFiles } from '@/lib/runFiles'
import { runDuration } from '@/lib/scheduledTasks'
import { isUnfinished, runState, startedFrom } from '@/lib/taskRuns'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { taskRuns } from '../resource'

function State({ of, t }: { of: Pick<ApiType<'TaskRun'>, 'state'>; t: Translate }) {
  const { variant, label } = runState(of.state, t)
  return <Badge variant={variant}>{label}</Badge>
}

/** One run: who or what started it, what it was given, how far it is, and what came of it. */
export default detailPage(taskRuns, {
  load: async ({ api, row: run }) => {
    const [{ data: task }, { data: sent }, file] = await Promise.all([
      api.task(run.task_name),
      api.taskRuns({ parent: run.task_id }),
      runFiles(),
    ])
    return { title: task?.title || run.task_name, hint: task?.description, sent: sent?.results ?? [], file }
  },
  title: ({ more }) => more.title,
  hint: ({ more }) => more.hint,
  badge: ({ t, row }) => <State of={row} t={t} />,
  actions: ({ t, row: run, more: { file } }) => (
    <>
      {run.has_file && run.may.includes('download') && (
        <a href={file(run.id)} className={buttonVariants({ size: 'sm' })}>
          {t('auth:taskRunsDownload')}
        </a>
      )}
      {run.may.includes('cancel') && <StopRunButton id={run.id} />}
      {run.may.includes('run_again') && <RunAgainButton id={run.id} />}
    </>
  ),
  main: ({ t, row: run, more: { title, sent } }) => (
    <>
      <RunProgress run={run} label={title} t={t} />
      {isUnfinished(run) && run.cancel_asked_at && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('auth:taskRunsStopping')}
        </p>
      )}
      {run.error && <Block title={t('auth:taskRunsErrorTitle')}>{run.error}</Block>}
      {run.input_hidden ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm text-muted-foreground">{t('auth:taskRunsInput')}</h2>
          <p className="text-sm">{t('auth:taskRunsInputHidden')}</p>
        </section>
      ) : (
        <Block title={t('auth:taskRunsInput')}>{JSON.stringify(run.input, null, 2)}</Block>
      )}
      {run.result !== null && <Block title={t('auth:taskRunsResult')}>{JSON.stringify(run.result, null, 2)}</Block>}
      {sent.length > 0 && (
        <TablePanel title={t('auth:taskRunsSent')}>
          <RowTable
            rows={sent}
            keyOf={(child) => child.id}
            empty=""
            fields={[
              {
                cell: (child) => (
                  <RowLink strong href={`/task-runs/${child.id}`}>
                    {child.task_name}
                  </RowLink>
                ),
              },
              { className: 'text-right', cell: (child) => <State of={child} t={t} /> },
            ]}
            t={t}
          />
        </TablePanel>
      )}
    </>
  ),
  fields: (show, { t, language, row: run }) => {
    const took = runDuration(
      { last_started_at: run.started_at, last_finished_at: run.finished_at, last_outcome: null },
      language
    )
    return [
      show.person(({ person_id: id, person_name: name }) => ({ id, name }), t('auth:taskRunsColumnStartedBy'), {
        nobody: t('auth:taskRunsNobody'),
      }),
      run.impersonator_id &&
        show.person(
          ({ impersonator_id: id, impersonator_name: name }) => ({ id, name }),
          t('auth:taskRunsImpersonator')
        ),
      show.text(
        ({ via, parent_id }) =>
          parent_id ? <RowLink href={`/task-runs/${parent_id}`}>{startedFrom(via, t)}</RowLink> : startedFrom(via, t),
        t('auth:taskRunsColumnFrom')
      ),
      run.queued_at && show.exact('queued_at', t('auth:taskRunsQueuedAt')),
      run.started_at && show.exact('started_at', t('auth:taskRunsStartedAt')),
      run.finished_at && show.exact('finished_at', t('auth:taskRunsFinishedAt')),
      took && show.text(() => took, t('auth:taskRunsTook')),
      run.attempts > 1 && show.text('attempts', t('auth:taskRunsAttempts')),
      run.has_file && show.exact('file_expires_at', t('auth:taskRunsFileUntil'), t('auth:taskRunsFileForGood')),
      show.text(
        ({ task_name }) => (
          <Link href={`/tasks/${encodeURIComponent(task_name)}`} className="font-mono text-2xs break-all">
            {task_name}
          </Link>
        ),
        t('auth:scheduledTasksRunsAs')
      ),
    ]
  },
})
