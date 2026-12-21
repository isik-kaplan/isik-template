{% if cookiecutter.webhooks == "users" %}import Link from 'next/link'
{% endif %}import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { DeliveriesBulkActions } from '@/components/app-webhooks/DeliveriesBulkActions'
import { RetryDeliveryButton } from '@/components/app-webhooks/RetryDeliveryButton'
import { UnparkEndpointButton } from '@/components/app-webhooks/UnparkEndpointButton'
import { kindsOf, standingOf } from '@/components/app-webhooks/standing'
import { BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeEveryWebhook, mayTendWebhooks } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type DeliveriesQuery = NonNullable<ApiQuery<'/v0/staff-webhook-deliveries/'>>
type State = ApiType<'DeliveryState'>

/** One webhook endpoint and what it was sent, newest first with each try; whoever tends the webhooks unparks it and
 *  retries a delivery that was given up on. */
export default async function WebhookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Asked>
}) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeEveryWebhook(me)) notFound()
  const { data: endpoint } = await api.staffWebhookEndpoint(id)
  if (!endpoint) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  // Spelled out: i18next-parser only finds a literal key.
  const states: Record<State, string> = {
    pending: t('auth:staffWebhookStatePending'),
    sending: t('auth:staffWebhookStateSending'),
    sent: t('auth:staffWebhookStateSent'),
    abandoned: t('auth:staffWebhookStateAbandoned'),
  }
  const specs = [
    filtersFor<DeliveriesQuery>().on({
      name: 'state',
      label: t('auth:staffWebhookStateFilter'),
      anyLabel: t('auth:staffWebhookAnyState'),
      options: (Object.keys(states) as State[]).map((state) => ({ value: state, label: states[state] })),
    }),
  ]
  const { data } = await api.staffWebhookDeliveries({ ...pagedQueryFrom(specs, asked), endpoint: id })
  const deliveries = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const tends = mayTendWebhooks(me)
  // Only a delivery given up on is sent again, so only those are picked.
  const abandoned = deliveries.filter((each) => each.state === 'abandoned').map((each) => each.id)
  const standing = standingOf(endpoint.standing, t)
  const back = { href: '/webhooks', label: t('auth:staffWebhooksBack') }

  return (
    <AdminPage
      title={endpoint.url}
      back={back}
      badge={<Badge variant={standing.variant}>{standing.label}</Badge>}
      actions={tends && endpoint.standing === 'parked' && <UnparkEndpointButton id={id} />}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ResourceFilters specs={specs} />
          <TablePanel title={t('auth:staffWebhookDeliveriesTitle')}>
            <BulkSelection ids={abandoned}>
              <DeliveriesBulkActions />
              <ListTable
                rows={deliveries.length}
                empty={emptyLine(
                  specs,
                  asked,
                  t('auth:staffWebhookDeliveriesEmpty'),
                  t('auth:staffWebhookDeliveriesNoMatches')
                )}
              >
                <TableHeader>
                  <TableRow>
                    {tends && (
                      <TableHead className="w-8">
                        <SelectAllBox label={t('auth:adminSelectAll')} />
                      </TableHead>
                    )}
                    <TableHead>{t('auth:staffWebhookColumnKind')}</TableHead>
                    <TableHead>{t('auth:staffWebhookColumnState')}</TableHead>
                    <TableHead>{t('auth:staffWebhookColumnAttempts')}</TableHead>
                    <TableHead>{t('auth:staffWebhookColumnCreated')}</TableHead>
                    {tends && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deliveries.map((delivery) => (
                    <TableRow key={delivery.id}>
                      {tends && (
                        <TableCell>
                          {abandoned.includes(delivery.id) && (
                            <RowBox id={delivery.id} label={t('auth:adminSelectRow', { name: delivery.kind })} />
                          )}
                        </TableCell>
                      )}
                      <TableCell className="font-mono text-2xs">{delivery.kind}</TableCell>
                      <TableCell>{states[delivery.state]}</TableCell>
                      <TableCell className="whitespace-normal">
                        <details>
                          <summary className="cursor-pointer">
                            {t('auth:staffWebhookAttempts', { count: delivery.attempts.length })}
                          </summary>
                          <ol className="mt-2 flex flex-col gap-1 text-2xs text-muted-foreground">
                            {delivery.attempts.map((attempt) => (
                              <li key={attempt.attempt_no}>
                                {t('auth:staffWebhookAttempt', {
                                  number: attempt.attempt_no,
                                  status: attempt.status_code ?? t('auth:staffWebhookNoAnswer'),
                                  ms: attempt.duration_ms,
                                })}
                                {attempt.error && ` - ${attempt.error}`}
                              </li>
                            ))}
                          </ol>
                        </details>
                      </TableCell>
                      <TableCell>{when.format(new Date(delivery.created_at))}</TableCell>
                      {tends && (
                        <TableCell className="text-right">
                          {delivery.state === 'abandoned' && <RetryDeliveryButton id={delivery.id} />}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </ListTable>
            </BulkSelection>
          </TablePanel>
          {paginator}
        </div>
        <DetailPanel>
{%- if cookiecutter.webhooks == "users" %}
          <DetailRow label={t('auth:staffWebhooksColumnOwner')}>
            <Link href={`/people/${endpoint.owner}`} className="hover:underline">
              {endpoint.owner_email}
            </Link>
          </DetailRow>
{%- endif %}
          <DetailRow label={t('auth:staffWebhooksColumnKinds')}>
            {kindsOf(endpoint).join(' · ') || t('auth:staffWebhooksNoKinds')}
          </DetailRow>
          <DetailRow label={t('auth:staffWebhookFailures')}>{endpoint.consecutive_failures}</DetailRow>
          <DetailRow label={t('auth:staffWebhookParkedAt')}>
            {endpoint.parked_at ? when.format(new Date(endpoint.parked_at)) : t('auth:staffWebhookNotParked')}
          </DetailRow>
          <DetailRow label={t('auth:staffWebhooksColumnLastDelivery')}>
            {endpoint.last_delivery_at
              ? when.format(new Date(endpoint.last_delivery_at))
              : t('auth:staffWebhooksNever')}
          </DetailRow>
          <DetailRow label={t('auth:staffWebhookCreated')}>{when.format(new Date(endpoint.created_at))}</DetailRow>
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
