import { KeepFresh } from '@/components/app/KeepFresh'

import type { Translate } from '@/i18n/config'
import { isUnfinished } from '@/lib/taskRuns'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Run = Pick<ApiType<'TaskRun'>, 'progress_done' | 'progress_total' | 'progress_note' | 'finished_at'>

/** How far a run is, moving while it goes on. A run that doesn't say shows nothing. */
export function RunProgress({ run, label, t }: { run: Run; label: string; t: Translate }) {
  const { progress_done: done, progress_total: total } = run
  return (
    <>
      {isUnfinished(run) && <KeepFresh />}
      {done !== null && total !== null && (
        <div className="flex min-w-40 flex-col gap-1">
          <progress aria-label={label} value={done} max={total} className="h-1.5 w-full accent-primary" />
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('auth:taskRunsProgress', { done, total })}
            {run.progress_note && ` · ${run.progress_note}`}
          </span>
        </div>
      )}
    </>
  )
}
