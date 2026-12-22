import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { sUseTranslation } from '@/i18n'
import { maySeeSupportSessions } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** One time support signed in as somebody: who, as whom, from when to when, and what was recorded of it. */
export default async function SupportSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeSupportSessions(me)) notFound()
  const [{ data: session }, { data: history }] = await Promise.all([
    api.staffSupportSession(id),
    api.supportSessionHistory(id),
  ])
  if (!session) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const back = { href: '/support-sessions', label: t('auth:supportSessionsBack') }
  const actions = {
    insert: t('auth:supportSessionHistoryStarted'),
    update: t('auth:adminHistoryUpdate'),
    delete: t('auth:adminHistoryDelete'),
  }
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <AdminPage title={t('auth:supportSessionTitle', { person: session.person })} back={back}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <HistoryTable
          events={history?.results ?? []}
          title={t('auth:adminHistoryTitle')}
          empty={t('auth:adminHistoryEmpty')}
          actions={actions}
          language={i18n.language}
        />
        <DetailPanel>
          <DetailRow label={t('auth:supportSessionsColumnPerson')}>
            <Link href={`/people/${session.user}`} className="font-medium hover:underline">
              {session.person}
            </Link>
          </DetailRow>
          <DetailRow label={t('auth:supportSessionsColumnBy')}>{session.impersonator_label}</DetailRow>
          <DetailRow label={t('auth:supportSessionsColumnStarted')}>
            {when.format(new Date(session.created_at))}
          </DetailRow>
          <DetailRow label={t('auth:supportSessionsColumnEnded')}>
            {session.ended_at ? when.format(new Date(session.ended_at)) : t('auth:adminSupportSessionsOngoing')}
          </DetailRow>
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
