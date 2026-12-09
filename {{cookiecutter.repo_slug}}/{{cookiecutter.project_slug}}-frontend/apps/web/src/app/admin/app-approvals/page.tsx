import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ApplicationStatusBadge } from '@/components/app-applications/ApplicationStatusBadge'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayReviewApplications } from '@/lib/access'
import { approvalLabel } from '@/lib/applicationApproval'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type ReviewQuery = NonNullable<ApiQuery<'/v0/oauth-application-reviews/'>>

/** Every application, waiting ones first, for the superusers who approve and withdraw them. */
export default async function ApplicationReviewsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !mayReviewApplications(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const specs = [
    filtersFor<ReviewQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:applicationsSearchPlaceholder'),
    }),
    filtersFor<ReviewQuery>().on({
      name: 'approval',
      label: t('auth:applicationReviewsFilter'),
      anyLabel: t('auth:applicationReviewsFilterAny'),
      options: (['pending', 'approved', 'disabled', 'withdrawn'] as const).map((approval) => ({
        value: approval,
        label: approvalLabel(approval, t),
      })),
    }),
    filtersFor<ReviewQuery>().ordering({ name: 'ordering', fields: ['name', 'approval', 'created'] }),
  ]
  const asked = await searchParams
  const { data } = await api.oauthApplicationReviews(pagedQueryFrom(specs, asked))
  const applications = data?.results ?? []
  // Awaited rather than nested as an element: an async element only renders under a server renderer.
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })

  return (
    <AdminPage title={t('auth:applicationReviewsTitle')} description={t('auth:applicationReviewsHint')}>
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:applicationReviewsTitle')}>
        <ListTable
          rows={applications.length}
          empty={emptyLine(specs, asked, t('auth:applicationReviewsEmpty'), t('auth:applicationReviewsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <SortableHeader field="name" label={t('auth:adminColumnName')} />
              <SortableHeader field="approval" label={t('auth:adminColumnStatus')} />
              <TableHead>{t('auth:adminColumnOwner')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {applications.map((application) => (
              <TableRow key={application.id}>
                <TableCell>
                  <Link href={`/app-approvals/${application.id}`} className="font-medium hover:underline">
                    {application.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <ApplicationStatusBadge
                    approval={application.approval}
                    label={approvalLabel(application.approval, t)}
                  />
                </TableCell>
                <TableCell>{application.owner}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
