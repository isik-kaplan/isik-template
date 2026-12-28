import { detailPage } from '@/components/app-admin/pages/detailPage'
import { listing } from '@/components/app-admin/pages/listing'
import { rowsOf } from '@/components/app-admin/pages/resource'
import { DeliveriesBulkActions } from '@/components/app-webhooks/DeliveriesBulkActions'
import { RetryDeliveryButton } from '@/components/app-webhooks/RetryDeliveryButton'
import { UnparkEndpointButton } from '@/components/app-webhooks/UnparkEndpointButton'
import { kindsOf, standingOf } from '@/components/app-webhooks/standing'
import { Badge } from '@/components/base/badge'

import type { Translate } from '@/i18n/config'
import { mayTendWebhooks } from '@/lib/access'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { webhooks } from '../resource'

type State = ApiType<'DeliveryState'>

const deliveries = rowsOf({
  list: 'staffWebhookDeliveries',
  named: (delivery) => delivery.kind,
  words: (t) => ({
    title: t('auth:staffWebhookDeliveriesTitle'),
    empty: t('auth:staffWebhookDeliveriesEmpty'),
    noMatches: t('auth:staffWebhookDeliveriesNoMatches'),
  }),
})

const statesIn = (t: Translate): Record<State, string> => ({
  pending: t('auth:staffWebhookStatePending'),
  sending: t('auth:staffWebhookStateSending'),
  sent: t('auth:staffWebhookStateSent'),
  abandoned: t('auth:staffWebhookStateAbandoned'),
})

function Attempts({ attempts, t }: { attempts: readonly ApiType<'DeliveryAttempt'>[]; t: Translate }) {
  return (
    <details>
      <summary className="cursor-pointer">{t('auth:staffWebhookAttempts', { count: attempts.length })}</summary>
      <ol className="mt-2 flex flex-col gap-1 text-2xs text-muted-foreground">
        {attempts.map((attempt) => (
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
  )
}

/** One webhook endpoint and what it was sent, newest first with each try; whoever tends the webhooks unparks it and
 *  retries a delivery that was given up on. */
export default detailPage(webhooks, {
  badge: ({ t, row }) => {
    const { variant, label } = standingOf(row.standing, t)
    return <Badge variant={variant}>{label}</Badge>
  },
  actions: ({ me, id, row }) => mayTendWebhooks(me) && row.standing === 'parked' && <UnparkEndpointButton id={id} />,
  main: async (page) => {
    const { me, t, id } = page
    const states = statesIn(t)
    const { body } = await listing(
      deliveries,
      page,
      {
        filters: (by) => [
          by.one({
            name: 'state',
            label: t('auth:staffWebhookStateFilter'),
            anyLabel: t('auth:staffWebhookAnyState'),
            options: (Object.keys(states) as State[]).map((state) => ({ value: state, label: states[state] })),
          }),
        ],
        fields: (show) => [
          { ...show.text('kind', t('auth:staffWebhookColumnKind')), className: 'font-mono text-2xs' },
          show.text(({ state }) => states[state], t('auth:staffWebhookColumnState')),
          {
            label: t('auth:staffWebhookColumnAttempts'),
            className: 'whitespace-normal',
            cell: ({ attempts }) => <Attempts attempts={attempts} t={t} />,
          },
          show.moment('created_at', t('auth:staffWebhookColumnCreated')),
          mayTendWebhooks(me) && {
            className: 'text-right',
            cell: (delivery) => delivery.state === 'abandoned' && <RetryDeliveryButton id={delivery.id} />,
          },
        ],
        // Only a delivery given up on is sent again, so only those are picked.
        bulk: {
          may: mayTendWebhooks,
          only: ({ state }) => state === 'abandoned',
          acts: () => <DeliveriesBulkActions />,
        },
      },
      { where: { endpoint: id } }
    )
    return body
  },
  fields: (show, { t }) => [
{%- if cookiecutter.webhooks == "users" %}
    show.person(({ owner: id, owner_email: name }) => ({ id, name }), t('auth:staffWebhooksColumnOwner')),
{%- endif %}
    show.text(
      (endpoint) => kindsOf(endpoint).join(' · ') || t('auth:staffWebhooksNoKinds'),
      t('auth:staffWebhooksColumnKinds')
    ),
    show.text('webhook_version', t('auth:staffWebhookVersion')),
    show.text('consecutive_failures', t('auth:staffWebhookFailures')),
    show.moment('parked_at', t('auth:staffWebhookParkedAt'), t('auth:staffWebhookNotParked')),
    show.moment('last_delivery_at', t('auth:staffWebhooksColumnLastDelivery'), t('auth:staffWebhooksNever')),
    show.moment('created_at', t('auth:staffWebhookCreated')),
  ],
})
