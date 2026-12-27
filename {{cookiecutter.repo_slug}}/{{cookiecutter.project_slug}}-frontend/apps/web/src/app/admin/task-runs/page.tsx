import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { KeepFresh } from '@/components/app/KeepFresh'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeTaskRuns } from '@/lib/access'
import { personLabel } from '@/lib/names'
import { serverApi } from '@/lib/serverApi'
import { RUN_STATES, STARTED_FROM, isUnfinished, runState, startedFrom } from '@/lib/taskRuns'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type RunsQuery = NonNullable<ApiQuery<'/v0/task-runs/'>>

/** What ran in the background, newest first: which task, who or what started it, and what became of it. */
export default async function TaskRunsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeTaskRuns(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const [{ data: tasks }, person] = await Promise.all([
    api.tasks(),
    // The picked person's name, so the filter reads as a person rather than an id.
    typeof asked.person === 'string' && asked.person ? api.user(asked.person).then(({ data }) => data) : undefined,
  ])
  const titles = Object.fromEntries((tasks ?? []).map((task) => [task.name, task.title || task.name]))
  const filters = filtersFor<RunsQuery>()
  const specs = [
    filters.search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:taskRunsSearchPlaceholder'),
    }),
    filters.on({
      name: 'task',
      label: t('auth:adminColumnTask'),
      anyLabel: t('auth:taskRunsAnyTask'),
      options: Object.entries(titles).map(([value, label]) => ({ value, label })),
    }),
    filters.on({
      name: 'state',
      label: t('auth:taskRunsColumnState'),
      anyLabel: t('auth:taskRunsAnyState'),
      options: RUN_STATES.map((state) => ({ value: state, label: runState(state, t).label })),
    }),
    filters.on({
      name: 'via',
      label: t('auth:taskRunsColumnFrom'),
      anyLabel: t('auth:taskRunsFromAnywhere'),
      options: STARTED_FROM.map((via) => ({ value: via, label: startedFrom(via, t) })),
    }),
    filters.remote({
      name: 'person',
      label: t('auth:taskRunsColumnStartedBy'),
      anyLabel: t('auth:adminAnyone'),
      source: 'people',
      valueLabel: person && personLabel(person),
    }),
    filters.date({ name: 'queued_from', label: t('auth:taskRunsQueuedFrom') }),
    filters.date({ name: 'queued_until', label: t('auth:taskRunsQueuedUntil') }),
  ]
  const { data } = await api.taskRuns(pagedQueryFrom(specs, asked))
  const runs = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <AdminPage title={t('auth:taskRunsTitle')} description={t('auth:taskRunsHint')}>
      {runs.some(isUnfinished) && <KeepFresh />}
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:taskRunsTitle')}>
        <ListTable
          rows={runs.length}
          empty={emptyLine(specs, asked, t('auth:taskRunsEmpty'), t('auth:taskRunsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:adminColumnTask')}</TableHead>
              <TableHead>{t('auth:taskRunsColumnWhen')}</TableHead>
              <TableHead>{t('auth:taskRunsColumnStartedBy')}</TableHead>
              <TableHead>{t('auth:taskRunsColumnFrom')}</TableHead>
              <TableHead>{t('auth:taskRunsColumnState')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.map((run) => {
              const state = runState(run.state, t)
              return (
                <TableRow key={run.id}>
                  <TableCell className="whitespace-normal">
                    <Link href={`/task-runs/${run.id}`} className="font-medium underline-offset-4 hover:underline">
                      {titles[run.task_name] ?? run.task_name}
                    </Link>
                  </TableCell>
                  <TableCell>{when.format(new Date((run.queued_at ?? run.started_at)!))}</TableCell>
                  <TableCell>
                    {run.person_id ? (
                      <Link href={`/people/${run.person_id}`} className="hover:underline">
                        {run.person_name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{t('auth:taskRunsNobody')}</span>
                    )}
                  </TableCell>
                  <TableCell>{startedFrom(run.via, t)}</TableCell>
                  <TableCell>
                    <Badge variant={state.variant}>{state.label}</Badge>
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
