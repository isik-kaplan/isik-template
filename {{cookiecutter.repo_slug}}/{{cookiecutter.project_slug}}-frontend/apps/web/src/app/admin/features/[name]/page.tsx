import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { FeatureChangesForm } from '@/components/app-admin/FeatureChangesForm'
import { GrantFeatureDialog } from '@/components/app-admin/GrantFeatureDialog'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayGrantFeatures, maySeeFeatures } from '@/lib/access'
import { grantSourceLabel, grantStatusLabel } from '@/lib/featureGrants'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type GrantsQuery = NonNullable<ApiQuery<'/v0/feature-grants/'>>

/** One declared feature: what it is, and every grant of it a page at a time, for staff. */
export default async function FeaturePage({
  params,
  searchParams,
}: {
  params: Promise<{ name: string }>
  searchParams: Promise<Asked>
}) {
  const name = decodeURIComponent((await params).name)
  const api = await serverApi()
  const [{ data: me }, { data: declared }, { data: changes }] = await Promise.all([
    api.me(),
    api.declaredFeatures(),
    api.featureChanges(name),
  ])
  const feature = declared?.find((each) => each.name === name)
  if (!me || !feature || !maySeeFeatures(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const specs = [
    filtersFor<GrantsQuery>().on({
      name: 'status',
      label: t('auth:featureGrantsColumnStatus'),
      anyLabel: t('auth:peopleFilterAny'),
      options: [
        { value: 'active', label: t('auth:featureGrantStatusActive') },
        { value: 'revoked', label: t('auth:featureGrantStatusRevoked') },
      ],
    }),
  ]
  const { data } = await api.featureGrants({ ...pagedQueryFrom(specs, asked), feature__name: name })
  const grants = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const back = { href: '/features', label: t('auth:featuresBack') }

  return (
    <AdminPage
      title={feature.label}
      description={feature.description}
      back={back}
      actions={mayGrantFeatures(me) && <GrantFeatureDialog declared={[feature]} />}
    >
      {changes && (
        <TablePanel title={t('auth:featureChangesTitle')}>
          {/* Keyed by what was read, so a save's fresh rows replace what the form holds. */}
          <FeatureChangesForm key={JSON.stringify(changes)} changes={changes} mayChange={mayGrantFeatures(me)} />
        </TablePanel>
      )}
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:featureHoldersTitle', { count: feature.holders })}>
        <ListTable
          rows={grants.length}
          empty={emptyLine(specs, asked, t('auth:featureGrantsEmpty'), t('auth:featureGrantsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:featureGrantsColumnPerson')}</TableHead>
              <TableHead>{t('auth:featureGrantsColumnSource')}</TableHead>
              <TableHead>{t('auth:featureGrantsColumnUntil')}</TableHead>
              <TableHead>{t('auth:featureGrantsColumnStatus')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grants.map((grant) => (
              <TableRow key={grant.id}>
                <TableCell>
                  <Link href={`/people/${grant.holder}`} className="font-medium hover:underline">
                    {grant.holder_email}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{grantSourceLabel(grant.source, t)}</TableCell>
                <TableCell>
                  {grant.expires_at ? when.format(new Date(grant.expires_at)) : t('auth:featureGrantsForever')}
                </TableCell>
                <TableCell>
                  <Badge variant={grant.status === 'active' ? 'secondary' : 'outline'}>
                    {grantStatusLabel(grant.status, t)}
                  </Badge>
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
