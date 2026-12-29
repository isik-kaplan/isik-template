import { redirect } from 'next/navigation'

import type { ReactNode } from 'react'

import { AnnouncementAudience } from '@/components/app-admin/AnnouncementAudience'
import { AnnouncementForm } from '@/components/app-admin/AnnouncementForm'
import { type Shown, detailPage } from '@/components/app-admin/pages/detailPage'
import { type Maybe, shown } from '@/components/app-admin/pages/fields'
import { When } from '@/components/app/When'
import { Badge } from '@/components/base/badge'

import { mayForceOneOffNotices, maySendOneOffNotices } from '@/lib/access'
import { announcementStatus, audienceLines, channelLabel } from '@/lib/announcements'
import { type Audience, audienceFrom, audienceQuery, peopleFilters, shows } from '@/lib/peopleFilters'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { announcements } from '../resource'

// Says the address bar holds the draft's people already: with no filter in it, that is everybody.
const FILTERED = 'filtered'

type NoticePage = Shown<ApiType<'OneOffNotice'>, undefined>

const audienceOf = ({ row }: NoticePage) => (row.audience ?? {}) as Audience

/** A draft, to finish and send. */
async function Draft(page: NoticePage) {
  const { api, me, t, asked, id, row: notice, etag } = page
  const kept = audienceOf(page)
  if (!asked[FILTERED]) {
    const query = audienceQuery(kept)
    query.set(FILTERED, '1')
    redirect(`/announcements/${id}?${query}`)
  }
  const specs = await peopleFilters(api, t)
  const audience = audienceFrom(specs, asked)
  const { data: reach } = await api.oneOffReach(audience)
  return (
    <>
      <AnnouncementAudience specs={specs} people={reach?.people} t={t}>
        {!shows(specs, kept) && (
          <p role="alert" className="text-sm text-destructive">
            {t('auth:announcementAudienceLost')}
          </p>
        )}
      </AnnouncementAudience>
      {/* Keyed on the version, so a refresh after somebody else's save shows theirs, not its own. */}
      <AnnouncementForm
        key={etag}
        audience={audience}
        people={reach?.people}
        channels={reach?.channels ?? []}
        mayForce={mayForceOneOffNotices(me)}
        draft={notice}
        etag={etag}
      />
    </>
  )
}

/** What was sent, and to whom. */
async function Sent(page: NoticePage) {
  const { api, t, row: notice } = page
  const lines = audienceLines(await peopleFilters(api, t), audienceOf(page), t)
  const facts: Maybe<[string, ReactNode]>[] = [
    [t('auth:announcementAudience'), lines.join('; ') || t('auth:peopleLabelsEveryone')],
    [t('auth:announcementChannelsLabel'), notice.channels.map((channel) => channelLabel(channel, t)).join(', ')],
    notice.forced && [t('auth:announcementReachingLabel'), t('auth:announcementForced')],
    notice.marketing && [t('auth:announcementReachingLabel'), t('auth:announcementMarketing')],
    notice.sending_from && [t('auth:announcementColumnSent'), <When key="at" at={notice.sending_from} />],
    notice.sending_from && [t('auth:announcementColumnReached'), String(notice.reached)],
    notice.sent_by_label && [t('auth:announcementSentBy'), notice.sent_by_label],
  ]
  return (
    <>
      <p className="whitespace-pre-wrap">{notice.body}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {shown(facts).map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

/** One one-off notice: a draft to finish and send, or what was sent and to whom. */
export default detailPage(announcements, {
  badge: ({ t, row }) => <Badge variant="secondary">{announcementStatus(row.status, t)}</Badge>,
  // Called rather than nested as elements: an async element only renders under a server renderer.
  children: (page) => (page.row.status === 'draft' && maySendOneOffNotices(page.me) ? Draft(page) : Sent(page)),
})
