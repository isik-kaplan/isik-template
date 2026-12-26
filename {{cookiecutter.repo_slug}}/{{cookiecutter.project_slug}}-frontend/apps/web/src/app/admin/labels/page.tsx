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
import { Button } from '@/components/base/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayManagePeople, maySeePeople } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type LabelsQuery = NonNullable<ApiQuery<'/v0/labels/'>>

/** The labels there are to put on accounts, for whoever reads every account. */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeePeople(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const specs = [
    filtersFor<LabelsQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:labelsSearchPlaceholder'),
    }),
    filtersFor<LabelsQuery>().ordering({ name: 'ordering', fields: ['name', 'created_at'] }),
  ]
  const asked = await searchParams
  const { data } = await api.labels(pagedQueryFrom(specs, asked))
  const labels = data?.results ?? []
  // Awaited rather than nested as an element: an async element only renders under a server renderer.
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const manages = mayManagePeople(me)

  return (
    <AdminPage
      title={t('auth:labelsTitle')}
      description={t('auth:labelsHint')}
      actions={manages && <Button render={<Link href="/labels/new" />}>{t('auth:labelNew')}</Button>}
    >
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:labelsTitle')}>
        <ListTable
          rows={labels.length}
          empty={emptyLine(specs, asked, t('auth:labelsEmpty'), t('auth:labelsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <SortableHeader field="name" label={t('auth:adminColumnName')} />
              <TableHead>{t('auth:labelReasonLabel')}</TableHead>
              <TableHead>{t('auth:adminPeople')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {labels.map((label) => (
              <TableRow key={label.id}>
                <TableCell>
                  {manages ? (
                    <Link href={`/labels/${label.id}`} className="font-medium hover:underline">
                      {label.name}
                    </Link>
                  ) : (
                    <span className="font-medium">{label.name}</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">{label.reason}</TableCell>
                <TableCell>
                  <Link href={`/people?labels=${encodeURIComponent(label.slug)}`} className="hover:underline">
                    {t('auth:labelSeePeople')}
                  </Link>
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
