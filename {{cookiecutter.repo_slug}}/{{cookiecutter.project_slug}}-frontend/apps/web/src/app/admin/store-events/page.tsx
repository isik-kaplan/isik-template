import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { RetryStoreEventButton } from '@/components/app-admin/RetryStoreEventButton'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayRetryStoreEvents, maySeeStoreEvents } from '@/lib/access'
import { personLabel } from '@/lib/names'
import { serverApi } from '@/lib/serverApi'
import { OUTCOMES, outcomeOf } from '@/lib/storeEvents'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type EventsQuery = NonNullable<ApiQuery<'/v0/store-events/'>>

/** What the stores sent about purchases, newest first, and what became of each; one that failed may be retried. */
export default async function StoreEventsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeStoreEvents(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const [{ data: types }, person] = await Promise.all([
    api.storeEventTypes(),
    // The picked person's name, so the filter reads as a person rather than an id.
    typeof asked.person === 'string' && asked.person ? api.user(asked.person).then(({ data }) => data) : undefined,
  ])
  const specs = [
    filtersFor<EventsQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:storeEventsSearchPlaceholder'),
    }),
    filtersFor<EventsQuery>().on({
      name: 'outcome',
      label: t('auth:storeEventsColumnOutcome'),
      anyLabel: t('auth:storeEventsAnyOutcome'),
      options: OUTCOMES.map((outcome) => ({ value: outcome, label: outcomeOf(outcome, t).label })),
    }),
    filtersFor<EventsQuery>().on({
      name: 'event_type',
      label: t('auth:storeEventsColumnType'),
      anyLabel: t('auth:storeEventsAnyType'),
      options: (types ?? []).map(({ name, label }) => ({ value: name, label })),
    }),
    filtersFor<EventsQuery>().remote({
      name: 'person',
      label: t('auth:storeEventsColumnPerson'),
      anyLabel: t('auth:adminAnyone'),
      source: 'people',
      valueLabel: person && personLabel(person),
    }),
    filtersFor<EventsQuery>().ordering({ name: 'ordering', fields: ['received_at'] }),
  ]
  const { data } = await api.storeEvents(pagedQueryFrom(specs, asked))
  const events = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const retries = mayRetryStoreEvents(me)

  return (
    <AdminPage title={t('auth:storeEventsTitle')} description={t('auth:storeEventsHint')}>
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:storeEventsTitle')}>
        <ListTable
          rows={events.length}
          empty={emptyLine(specs, asked, t('auth:storeEventsEmpty'), t('auth:storeEventsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <SortableHeader field="received_at" label={t('auth:storeEventsColumnReceived')} />
              <TableHead>{t('auth:storeEventsColumnSource')}</TableHead>
              <TableHead>{t('auth:storeEventsColumnType')}</TableHead>
              <TableHead>{t('auth:storeEventsColumnPerson')}</TableHead>
              <TableHead>{t('auth:storeEventsColumnOutcome')}</TableHead>
              {retries && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((event) => {
              const outcome = outcomeOf(event.outcome, t)
              return (
                <TableRow key={event.id}>
                  <TableCell>
                    <Link href={`/store-events/${event.id}`} className="font-medium hover:underline">
                      {when.format(new Date(event.received_at))}
                    </Link>
                  </TableCell>
                  <TableCell>{event.source}</TableCell>
                  <TableCell>{event.event_type_label}</TableCell>
                  <TableCell>
                    {event.person ? (
                      <Link href={`/people/${event.person}`} className="hover:underline">
                        {event.person_label}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{t('auth:storeEventsNobody')}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={outcome.variant}>{outcome.label}</Badge>
                  </TableCell>
                  {retries && (
                    <TableCell className="text-right">
                      {event.outcome === 'failed' && <RetryStoreEventButton id={event.id} />}
                    </TableCell>
                  )}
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
