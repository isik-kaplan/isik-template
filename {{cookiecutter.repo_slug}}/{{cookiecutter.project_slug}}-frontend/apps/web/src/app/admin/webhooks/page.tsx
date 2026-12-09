import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { STANDINGS, kindsOf, standingOf } from '@/components/app-webhooks/standing'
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
import { maySeeEveryWebhook } from '@/lib/access'
{%- if cookiecutter.webhooks == "users" %}
import { personLabel } from '@/lib/names'
{%- endif %}
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type EndpointsQuery = NonNullable<ApiQuery<'/v0/staff-webhook-endpoints/'>>

/** Every webhook endpoint, for staff: {% if cookiecutter.webhooks == "users" %}whose it is, {% endif %}where it points, what it is sent and how it stands. */
export default async function WebhooksPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeEveryWebhook(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
{%- if cookiecutter.webhooks == "users" %}
  // The picked owner's name, so the filter reads as a person rather than an id.
  const owner = typeof asked.owner === 'string' && asked.owner ? (await api.user(asked.owner)).data : undefined
{%- endif %}
  const specs = [
    filtersFor<EndpointsQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:staffWebhooksSearchPlaceholder'),
    }),
    filtersFor<EndpointsQuery>().on({
      name: 'standing',
      label: t('auth:staffWebhooksStandingFilter'),
      anyLabel: t('auth:staffWebhooksAnyStanding'),
      options: STANDINGS.map((standing) => ({ value: standing, label: standingOf(standing, t).label })),
    }),
{%- if cookiecutter.webhooks == "users" %}
    filtersFor<EndpointsQuery>().remote({
      name: 'owner',
      label: t('auth:staffWebhooksOwnerFilter'),
      anyLabel: t('auth:adminAnyone'),
      source: 'people',
      valueLabel: owner && personLabel(owner),
    }),
{%- endif %}
    filtersFor<EndpointsQuery>().ordering({ name: 'ordering', fields: ['url', 'last_delivery_at'] }),
  ]
  const { data } = await api.staffWebhookEndpoints(pagedQueryFrom(specs, asked))
  const endpoints = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <AdminPage title={t('auth:staffWebhooksTitle')} description={t('auth:staffWebhooksHint')}>
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:staffWebhooksTitle')}>
        <ListTable
          rows={endpoints.length}
          empty={emptyLine(specs, asked, t('auth:staffWebhooksEmpty'), t('auth:staffWebhooksNoMatches'))}
        >
          <TableHeader>
            <TableRow>
{%- if cookiecutter.webhooks == "users" %}
              <TableHead>{t('auth:staffWebhooksColumnOwner')}</TableHead>
{%- endif %}
              <SortableHeader field="url" label={t('auth:staffWebhooksColumnUrl')} />
              <TableHead>{t('auth:staffWebhooksColumnKinds')}</TableHead>
              <TableHead>{t('auth:staffWebhooksColumnStanding')}</TableHead>
              <SortableHeader field="last_delivery_at" label={t('auth:staffWebhooksColumnLastDelivery')} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {endpoints.map((endpoint) => {
              const standing = standingOf(endpoint.standing, t)
              return (
                <TableRow key={endpoint.id}>
{%- if cookiecutter.webhooks == "users" %}
                  <TableCell>
                    <Link href={`/people/${endpoint.owner}`} className="hover:underline">
                      {endpoint.owner_email}
                    </Link>
                  </TableCell>
{%- endif %}
                  <TableCell className="max-w-80 truncate">
                    <Link href={`/webhooks/${endpoint.id}`} className="font-medium hover:underline">
                      {endpoint.url}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">
                    {kindsOf(endpoint).join(' · ') || t('auth:staffWebhooksNoKinds')}
                  </TableCell>
                  <TableCell>
                    <Badge variant={standing.variant}>{standing.label}</Badge>
                  </TableCell>
                  <TableCell>
                    {endpoint.last_delivery_at
                      ? when.format(new Date(endpoint.last_delivery_at))
                      : t('auth:staffWebhooksNever')}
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
