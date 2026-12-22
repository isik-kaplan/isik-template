import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeSupportSessions } from '@/lib/access'
import { personLabel } from '@/lib/names'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type SessionsQuery = NonNullable<ApiQuery<'/v0/support-sessions/'>>

/** Every time support signed in as somebody, newest first, for staff to review. */
export default async function SupportSessionsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeSupportSessions(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  // Each picked person's name, so the filters read as people rather than ids.
  const named = async (id: unknown) => (typeof id === 'string' && id ? (await api.user(id)).data : undefined)
  const [person, by] = await Promise.all([named(asked.user), named(asked.impersonator)])
  const specs = [
    filtersFor<SessionsQuery>().remote({
      name: 'user',
      label: t('auth:supportSessionsPersonFilter'),
      anyLabel: t('auth:adminAnyone'),
      source: 'people',
      valueLabel: person && personLabel(person),
    }),
    filtersFor<SessionsQuery>().remote({
      name: 'impersonator',
      label: t('auth:supportSessionsByFilter'),
      anyLabel: t('auth:adminAnyone'),
      source: 'people',
      valueLabel: by && personLabel(by),
    }),
  ]
  const { data } = await api.everySupportSession(pagedQueryFrom(specs, asked))
  const sessions = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <AdminPage title={t('auth:supportSessionsAdminTitle')} description={t('auth:supportSessionsAdminHint')}>
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:supportSessionsAdminTitle')}>
        <ListTable
          rows={sessions.length}
          empty={emptyLine(specs, asked, t('auth:supportSessionsAdminEmpty'), t('auth:supportSessionsAdminNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:supportSessionsColumnPerson')}</TableHead>
              <TableHead>{t('auth:supportSessionsColumnBy')}</TableHead>
              <TableHead>{t('auth:supportSessionsColumnStarted')}</TableHead>
              <TableHead>{t('auth:supportSessionsColumnEnded')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.map((session) => (
              <TableRow key={session.id}>
                <TableCell>
                  <Link href={`/people/${session.user}`} className="font-medium hover:underline">
                    {session.person}
                  </Link>
                </TableCell>
                <TableCell>{session.impersonator_label}</TableCell>
                <TableCell>
                  <Link href={`/support-sessions/${session.id}`} className="hover:underline">
                    {when.format(new Date(session.created_at))}
                  </Link>
                </TableCell>
                <TableCell>
                  {session.ended_at ? when.format(new Date(session.ended_at)) : t('auth:adminSupportSessionsOngoing')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
