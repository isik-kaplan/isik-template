import { RetryStoreEventButton } from '@/components/app-admin/RetryStoreEventButton'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { Block } from '@/components/app/Block'
import { Badge } from '@/components/base/badge'

import { mayRetryStoreEvents } from '@/lib/access'
import { outcomeOf } from '@/lib/storeEvents'

import { storeEvents } from '../resource'

/** One event a store sent: what became of it, why it last failed, and what it said, its secrets left out. */
export default detailPage(storeEvents, {
  title: ({ t, row }) => row.event_type_label || t('auth:storeEventsUntyped'),
  badge: ({ t, row }) => {
    const { variant, label } = outcomeOf(row.outcome, t)
    return <Badge variant={variant}>{label}</Badge>
  },
  actions: ({ me, row }) =>
    mayRetryStoreEvents(me) && row.outcome === 'failed' && <RetryStoreEventButton id={row.id} />,
  main: ({ t, row }) => (
    <>
      {row.last_error && <Block title={t('auth:storeEventsLastError')}>{row.last_error}</Block>}
      <Block title={t('auth:storeEventsPayload')}>{JSON.stringify(row.payload, null, 2)}</Block>
    </>
  ),
  fields: (show, { t, row }) => [
    show.moment('received_at', t('auth:storeEventsColumnReceived')),
    show.text('source', t('auth:storeEventsColumnSource')),
    show.person(({ person: id, person_label: name }) => ({ id, name }), t('auth:storeEventsColumnPerson'), {
      nobody: t('auth:storeEventsNobody'),
    }),
    show.text('attempt_count', t('auth:storeEventsAttempts')),
    row.outcome === 'waiting' && show.moment('next_attempt_at', t('auth:storeEventsNextAttempt')),
    row.processed_at && show.moment('processed_at', t('auth:storeEventsFinished')),
    row.event_id && show.code('event_id', t('auth:storeEventsEventId')),
  ],
})
