import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeOneOffNotices, maySendOneOffNotices } from '@/lib/access'
import { announcementStatus } from '@/lib/announcements'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type Query = NonNullable<ApiQuery<'/v0/one-off-notices/'>>

/** What was said once, and what is still being written, for staff and whoever may send. */
export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeOneOffNotices(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const specs = [
    filtersFor<Query>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:announcementsSearchPlaceholder'),
    }),
    filtersFor<Query>().on({
      name: 'status',
      label: t('auth:adminColumnStatus'),
      anyLabel: t('auth:peopleFilterAny'),
      options: (['draft', 'sending', 'sent'] as const).map((status) => ({
        value: status,
        label: announcementStatus(status, t),
      })),
    }),
    filtersFor<Query>().ordering({ name: 'ordering', fields: ['title', 'sending_from'] }),
  ]
  const asked = await searchParams
  const { data } = await api.oneOffNotices(pagedQueryFrom(specs, asked))
  const notices = data?.results ?? []
  // Awaited rather than nested as an element: an async element only renders under a server renderer.
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })

  return (
    <AdminPage
      title={t('auth:announcementsTitle')}
      description={t('auth:announcementsHint')}
      actions={
        maySendOneOffNotices(me) && (
          <Button render={<Link href="/announcements/new" />}>{t('auth:announcementNew')}</Button>
        )
      }
    >
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:announcementsTitle')}>
        <ListTable
          rows={notices.length}
          empty={emptyLine(specs, asked, t('auth:announcementsEmpty'), t('auth:announcementsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <SortableHeader field="title" label={t('auth:announcementTitleLabel')} />
              <TableHead>{t('auth:adminColumnStatus')}</TableHead>
              <SortableHeader field="sending_from" label={t('auth:announcementColumnSent')} />
              <TableHead>{t('auth:announcementColumnReached')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notices.map((notice) => (
              <TableRow key={notice.id}>
                <TableCell className="whitespace-normal">
                  <Link href={`/announcements/${notice.id}`} className="font-medium hover:underline">
                    {notice.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant={notice.status === 'draft' ? 'outline' : 'secondary'}>
                    {announcementStatus(notice.status, t)}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {notice.sending_from && when.format(new Date(notice.sending_from))}
                </TableCell>
                <TableCell className="text-muted-foreground">{notice.status !== 'draft' && notice.reached}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
