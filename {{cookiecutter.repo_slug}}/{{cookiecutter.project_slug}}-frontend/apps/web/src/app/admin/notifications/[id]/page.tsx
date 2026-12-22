import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { ChannelTags } from '@/components/app-admin/NoticeChannels'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { Badge } from '@/components/base/badge'

import { sUseTranslation } from '@/i18n'
import { isStaff } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** One notification kind: who gets it on each channel, what writes it, and every change to its policy. */
export default async function NotificationKindPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !isStaff(me)) notFound()
  const [{ data: kind }, { data: history }] = await Promise.all([
    api.noticeKindPolicy(id),
    api.noticeKindPolicyHistory(id),
  ])
  if (!kind) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const back = { href: '/notifications', label: t('auth:noticeBack') }
  const actions = {
    insert: t('auth:adminHistoryInsert'),
    update: t('auth:adminHistoryUpdate'),
    delete: t('auth:adminHistoryDelete'),
  }
  const recorded = kind.source === 'recorded'
  // Spelled out: i18next-parser only finds a literal key.
  const sources: Record<string, string> = {
    trigger: t('auth:noticeSourceTrigger'),
    application: t('auth:noticeSourceApplication'),
    recorded: t('auth:noticeSourceRecorded'),
  }

  return (
    <AdminPage title={kind.label} description={recorded ? undefined : kind.description} back={back}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <HistoryTable
          events={history ?? []}
          title={t('auth:adminHistoryTitle')}
          empty={t('auth:adminHistoryEmpty')}
          actions={actions}
          language={i18n.language}
        />
        <DetailPanel>
          {/* A recorded mail's description is its template: code, like the name. */}
          <DetailRow label={t('auth:noticeName')}>
            <span className="font-mono text-2xs">{recorded ? kind.description : kind.name}</span>
          </DetailRow>
          <DetailRow label={t('auth:noticeSource')}>{sources[kind.source]}</DetailRow>
          <DetailRow label={t('auth:noticePoliciesColumnChannels')}>
            {recorded ? (
              <Badge variant="secondary">{t('auth:noticeRecorded')}</Badge>
            ) : (
              <ChannelTags kind={kind} t={t} />
            )}
          </DetailRow>
        </DetailPanel>
      </div>
    </AdminPage>
  )
}
