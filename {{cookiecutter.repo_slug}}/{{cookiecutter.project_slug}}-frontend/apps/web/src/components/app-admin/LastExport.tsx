import Link from 'next/link'

import { RunProgress } from '@/components/app/RunProgress'
import { StopRunButton } from '@/components/app/StopRunButton'
import { buttonVariants } from '@/components/base/button'

import type { Translate } from '@/i18n/config'
import { isUnfinished, runState } from '@/lib/taskRuns'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** This person's last export of people while it's made, and while its file can be downloaded. */
export function LastExport({ run, file, t }: { run: ApiType<'TaskRun'>; file: string; t: Translate }) {
  if (!isUnfinished(run) && !run.may.includes('download')) return null
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border border-border bg-muted/30 px-4 py-3 text-sm">
      <span className="font-medium">
        {isUnfinished(run)
          ? t('auth:peopleExportIs', { state: runState(run.state, t).label })
          : t('auth:peopleExportReady')}
      </span>
      <RunProgress run={run} label={t('auth:peopleExportTitle')} t={t} />
      {run.may.includes('cancel') && <StopRunButton id={run.id} />}
      {run.may.includes('download') && (
        <a href={file} className={buttonVariants({ size: 'sm' })}>
          {t('auth:taskRunsDownload')}
        </a>
      )}
      <Link href="/people/exports" className="hover:underline">
        {t('auth:peopleExportsTitle')}
      </Link>
    </div>
  )
}
