import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { ChannelTags } from '@/components/app-admin/NoticeChannels'
import { NoticePolicyForm } from '@/components/app-admin/NoticePolicyForm'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { Badge } from '@/components/base/badge'

import { mayChangeNoticePolicies } from '@/lib/access'

import { noticeKinds } from '../resource'

/** One notification kind: who gets it on each channel, what writes it, and every change to its policy. */
export default detailPage(noticeKinds, {
  load: async ({ api, id }) => (await api.noticeKindPolicyHistory(id)).data,
  hint: ({ row }) => (row.source === 'recorded' ? undefined : row.description),
  main: ({ me, t, language, row, more: events }) => (
    <>
      {mayChangeNoticePolicies(me) && row.changeable.length > 0 && <NoticePolicyForm kind={row} />}
      <HistoryTable events={events} t={t} language={language} />
    </>
  ),
  fields: (show, { t, row }) => {
    const recorded = row.source === 'recorded'
    const sources: Record<string, string> = {
      trigger: t('auth:noticeSourceTrigger'),
      application: t('auth:noticeSourceApplication'),
      recorded: t('auth:noticeSourceRecorded'),
    }
    return [
      // A recorded mail's description is its template: code, like the name.
      show.code(recorded ? 'description' : 'name', t('auth:noticeName')),
      show.text(({ source }) => sources[source], t('auth:noticeSource')),
      show.text(
        (kind) =>
          recorded ? <Badge variant="secondary">{t('auth:noticeRecorded')}</Badge> : <ChannelTags kind={kind} t={t} />,
        t('auth:noticePoliciesColumnChannels')
      ),
    ]
  },
})
