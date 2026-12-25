import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { RetryStoreEventButton } from '@/components/app-admin/RetryStoreEventButton'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { Badge } from '@/components/base/badge'

import { sUseTranslation } from '@/i18n'
import { mayRetryStoreEvents, maySeeStoreEvents } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'
import { outcomeOf } from '@/lib/storeEvents'

const BLOCK = 'overflow-auto border border-border bg-muted p-2 font-mono text-xs whitespace-pre-wrap'

/** One event a store sent: what became of it, why it last failed, and what it said, its secrets left out. */
export default async function StoreEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeStoreEvents(me)) notFound()
  const { data: event } = await api.storeEvent(id)
  if (!event) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const outcome = outcomeOf(event.outcome, t)
  const back = { href: '/store-events', label: t('auth:storeEventsBack') }

  return (
    <AdminPage
      title={event.event_type_label || t('auth:storeEventsUntyped')}
      back={back}
      badge={<Badge variant={outcome.variant}>{outcome.label}</Badge>}
      actions={mayRetryStoreEvents(me) && event.outcome === 'failed' && <RetryStoreEventButton id={event.id} />}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {event.last_error && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm text-muted-foreground">{t('auth:storeEventsLastError')}</h2>
              <pre className={BLOCK}>{event.last_error}</pre>
            </section>
          )}
          <section className="flex flex-col gap-2">
            <h2 className="text-sm text-muted-foreground">{t('auth:storeEventsPayload')}</h2>
            <pre className={BLOCK}>{JSON.stringify(event.payload, null, 2)}</pre>
          </section>
        </div>
        <DetailPanel>
          <DetailRow label={t('auth:storeEventsColumnReceived')}>{when.format(new Date(event.received_at))}</DetailRow>
          <DetailRow label={t('auth:storeEventsColumnSource')}>{event.source}</DetailRow>
          <DetailRow label={t('auth:storeEventsColumnPerson')}>
            {event.person ? (
              <Link href={`/people/${event.person}`} className="hover:underline">
                {event.person_label}
              </Link>
            ) : (
              t('auth:storeEventsNobody')
            )}
          </DetailRow>
          <DetailRow label={t('auth:storeEventsAttempts')}>{event.attempt_count}</DetailRow>
          {event.outcome === 'waiting' && (
            <DetailRow label={t('auth:storeEventsNextAttempt')}>
              {when.format(new Date(event.next_attempt_at))}
            </DetailRow>
          )}
          {event.processed_at && (
            <DetailRow label={t('auth:storeEventsFinished')}>{when.format(new Date(event.processed_at))}</DetailRow>
          )}
          {event.event_id && (
            <DetailRow label={t('auth:storeEventsEventId')}>
              <span className="font-mono text-2xs break-all">{event.event_id}</span>
            </DetailRow>
          )}
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
