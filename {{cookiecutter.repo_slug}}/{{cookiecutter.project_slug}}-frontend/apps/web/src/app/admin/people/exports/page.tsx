import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import type { Asked, FilterSpec } from '@/components/app/Filters/filterSpec'
import { pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { RunProgress } from '@/components/app/RunProgress'
import { StopRunButton } from '@/components/app/StopRunButton'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { buttonVariants } from '@/components/base/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayExportPeople, maySeeTaskRuns } from '@/lib/access'
import { TASK } from '@/lib/peopleExport'
import { runFiles } from '@/lib/runFiles'
import { serverApi } from '@/lib/serverApi'
import { runState } from '@/lib/taskRuns'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type RunsQuery = NonNullable<ApiQuery<'/v0/task-runs/'>>

/** Who exported people, and when: a person's own, or everybody's for whoever sees every task's runs. */
export default async function PeopleExportsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !(mayExportPeople(me) || maySeeTaskRuns(me))) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const specs: FilterSpec<RunsQuery>[] = []
  const { data } = await api.taskRuns({ ...pagedQueryFrom(specs, asked), task: TASK })
  const runs = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const back = { href: '/people', label: t('auth:peopleTitle') }
  const file = await runFiles()

  return (
    <AdminPage title={t('auth:peopleExportsTitle')} description={t('auth:peopleExportsHint')} back={back}>
      <TablePanel title={t('auth:peopleExportsTitle')}>
        <ListTable rows={runs.length} empty={t('auth:peopleExportsEmpty')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:taskRunsColumnWhen')}</TableHead>
              <TableHead>{t('auth:taskRunsColumnStartedBy')}</TableHead>
              <TableHead>{t('auth:peopleExportsPeople')}</TableHead>
              <TableHead>{t('auth:taskRunsColumnState')}</TableHead>
              <TableHead>{t('auth:taskRunsFileUntil')}</TableHead>
              <TableHead>
                <span className="sr-only">{t('auth:taskRunsDownload')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.map((run) => {
              const state = runState(run.state, t)
              const result = run.result as { rows?: number } | null
              return (
                <TableRow key={run.id}>
                  <TableCell>{when.format(new Date((run.queued_at ?? run.started_at)!))}</TableCell>
                  <TableCell>{run.person_name || t('auth:taskRunsNobody')}</TableCell>
                  <TableCell>{result?.rows?.toLocaleString(i18n.language)}</TableCell>
                  <TableCell>
                    <Badge variant={state.variant}>{state.label}</Badge>
                    <RunProgress run={run} label={t('auth:peopleExportTitle')} t={t} />
                  </TableCell>
                  <TableCell>
                    {run.has_file &&
                      (run.file_expires_at
                        ? when.format(new Date(run.file_expires_at))
                        : t('auth:taskRunsFileForGood'))}
                  </TableCell>
                  <TableCell className="text-right">
                    {run.may.includes('cancel') && <StopRunButton id={run.id} />}
                    {run.may.includes('download') && (
                      <a href={file(run.id)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                        {t('auth:taskRunsDownload')}
                      </a>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </ListTable>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
