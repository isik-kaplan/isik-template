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
import { mayChangeGroups, maySeePeople } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type GroupsQuery = NonNullable<ApiQuery<'/v0/groups/'>>

/** Every group and what it gives, for whoever reads every account. */
export default async function GroupsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeePeople(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const specs = [
    filtersFor<GroupsQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:groupsSearchPlaceholder'),
    }),
    filtersFor<GroupsQuery>().ordering({ name: 'ordering', fields: ['name', 'created_at'] }),
  ]
  const asked = await searchParams
  const [{ data }, { data: declared }] = await Promise.all([
    api.groups(pagedQueryFrom(specs, asked)),
    api.permissions(),
  ])
  const groups = data?.results ?? []
  // Awaited rather than nested as an element: an async element only renders under a server renderer.
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })

  return (
    <AdminPage
      title={t('auth:groupsTitle')}
      description={t('auth:groupsHint')}
      actions={mayChangeGroups(me) && <Button render={<Link href="/groups/new" />}>{t('auth:groupNew')}</Button>}
    >
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:groupsTitle')}>
        <ListTable
          rows={groups.length}
          empty={emptyLine(specs, asked, t('auth:groupsEmpty'), t('auth:groupsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <SortableHeader field="name" label={t('auth:adminColumnName')} />
              <TableHead>{t('auth:adminColumnPermissions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <TableRow key={group.id}>
                <TableCell>
                  <Link href={`/groups/${group.id}`} className="font-medium hover:underline">
                    {group.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {permissionLabels(group.permissions, declared).join(' · ') || t('auth:groupGivesNothing')}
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
