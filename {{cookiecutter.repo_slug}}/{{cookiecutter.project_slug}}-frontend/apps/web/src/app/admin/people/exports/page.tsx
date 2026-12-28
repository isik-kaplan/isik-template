import { AdminPage } from '@/components/app-admin/AdminPage'
import { listing } from '@/components/app-admin/pages/listing'
import { rowsOf } from '@/components/app-admin/pages/resource'
import { visit } from '@/components/app-admin/pages/visit'
import type { Asked } from '@/components/app/Filters/filterSpec'
import { RunProgress } from '@/components/app/RunProgress'
import { StopRunButton } from '@/components/app/StopRunButton'
import { Badge } from '@/components/base/badge'
import { buttonVariants } from '@/components/base/button'

import { mayExportPeople, maySeeTaskRuns } from '@/lib/access'
import { TASK } from '@/lib/peopleExport'
import { runFiles } from '@/lib/runFiles'
import { runState } from '@/lib/taskRuns'

const peopleExports = rowsOf({
  list: 'taskRuns',
  words: (t) => ({
    title: t('auth:peopleExportsTitle'),
    empty: t('auth:peopleExportsEmpty'),
  }),
})

/** Who exported people, and when: a person's own, or everybody's for whoever sees every task's runs. */
export default async function PeopleExportsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const visitor = await visit((me) => mayExportPeople(me) || maySeeTaskRuns(me))
  const page = { ...visitor, asked: await searchParams, more: await runFiles() }
  const { body } = await listing(
    peopleExports,
    page,
    {
      fields: (show, { t, language, more: file }) => [
        show.moment((run) => run.queued_at ?? run.started_at, t('auth:taskRunsColumnWhen')),
        show.text((run) => run.person_name || t('auth:taskRunsNobody'), t('auth:taskRunsColumnStartedBy')),
        show.text(
          (run) => (run.result as { rows?: number } | null)?.rows?.toLocaleString(language),
          t('auth:peopleExportsPeople')
        ),
        {
          label: t('auth:taskRunsColumnState'),
          cell: (run) => {
            const state = runState(run.state, t)
            return (
              <>
                <Badge variant={state.variant}>{state.label}</Badge>
                <RunProgress run={run} label={t('auth:peopleExportTitle')} t={t} />
              </>
            )
          },
        },
        show.text(
          (run) => run.has_file && (run.file_expires_at ? show.at(run.file_expires_at) : t('auth:taskRunsFileForGood')),
          t('auth:taskRunsFileUntil')
        ),
        {
          label: <span className="sr-only">{t('auth:taskRunsDownload')}</span>,
          className: 'text-right',
          cell: (run) => (
            <>
              {run.may.includes('cancel') && <StopRunButton id={run.id} />}
              {run.may.includes('download') && (
                <a href={file(run.id)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  {t('auth:taskRunsDownload')}
                </a>
              )}
            </>
          ),
        },
      ],
    },
    { where: { task: TASK } }
  )
  const { t } = visitor
  const back = { href: '/people', label: t('auth:peopleTitle') }

  return (
    <AdminPage title={t('auth:peopleExportsTitle')} description={t('auth:peopleExportsHint')} back={back}>
      {body}
    </AdminPage>
  )
}
