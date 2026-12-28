import { RetryStoreEventButton } from '@/components/app-admin/RetryStoreEventButton'
import { listPage } from '@/components/app-admin/pages/listPage'

import { mayRetryStoreEvents } from '@/lib/access'
import { OUTCOMES, outcomeOf } from '@/lib/storeEvents'

import { storeEvents } from './resource'

/** What the stores sent about purchases, newest first, and what became of each; one that failed may be retried. */
export default listPage(storeEvents, {
  load: async ({ api }) => (await api.storeEventTypes()).data ?? [],
  filters: (by, { t, more: types }) => [
    by.search(),
    by.one({
      name: 'outcome',
      label: t('auth:storeEventsColumnOutcome'),
      anyLabel: t('auth:storeEventsAnyOutcome'),
      options: OUTCOMES.map((outcome) => ({ value: outcome, label: outcomeOf(outcome, t).label })),
    }),
    by.one({
      name: 'event_type',
      label: t('auth:storeEventsColumnType'),
      anyLabel: t('auth:storeEventsAnyType'),
      options: types.map(({ name, label }) => ({ value: name, label })),
    }),
    by.person('person', t('auth:storeEventsColumnPerson')),
  ],
  sort: ['received_at'],
  fields: (show, { me, t }) => [
    {
      ...show.own(({ received_at }) => show.at(received_at), t('auth:storeEventsColumnReceived')),
      name: 'received_at',
    },
    show.text('source', t('auth:storeEventsColumnSource')),
    show.text('event_type_label', t('auth:storeEventsColumnType')),
    show.person(({ person: id, person_label: name }) => ({ id, name }), t('auth:storeEventsColumnPerson'), {
      nobody: <span className="text-muted-foreground">{t('auth:storeEventsNobody')}</span>,
    }),
    show.badge(({ outcome }) => outcomeOf(outcome, t), t('auth:storeEventsColumnOutcome')),
    mayRetryStoreEvents(me) && {
      className: 'text-right',
      cell: ({ id, outcome }) => outcome === 'failed' && <RetryStoreEventButton id={id} />,
    },
  ],
})
