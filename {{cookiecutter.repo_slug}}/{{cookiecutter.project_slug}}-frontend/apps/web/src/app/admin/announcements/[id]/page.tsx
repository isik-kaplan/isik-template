import { notFound, redirect } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { AnnouncementForm } from '@/components/app-admin/AnnouncementForm'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import type { Asked } from '@/components/app/Filters/filterSpec'
import { Badge } from '@/components/base/badge'

import { sUseTranslation } from '@/i18n'
import { mayForceOneOffNotices, maySeeOneOffNotices, maySendOneOffNotices } from '@/lib/access'
import { announcementStatus, audienceLines, channelLabel } from '@/lib/announcements'
import { type Audience, audienceFrom, audienceQuery, peopleFilters, shows } from '@/lib/peopleFilters'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

// Says the address bar holds the draft's people already: with no filter in it, that is everybody.
const FILTERED = 'filtered'

/** One one-off notice: a draft to finish and send, or what was sent and to whom. */
export default async function AnnouncementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Asked>
}) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: notice, response }] = await Promise.all([api.me(), api.oneOffNotice(id)])
  if (!me || !notice || !maySeeOneOffNotices(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const kept = (notice.audience ?? {}) as Audience
  const back = { href: '/announcements', label: t('auth:announcementsBack') }
  const badge = <Badge variant="secondary">{announcementStatus(notice.status, t)}</Badge>

  if (notice.status === 'draft' && maySendOneOffNotices(me)) {
    const asked = await searchParams
    if (!asked[FILTERED]) {
      const query = audienceQuery(kept)
      query.set(FILTERED, '1')
      redirect(`/announcements/${id}?${query}`)
    }
    const specs = await peopleFilters(api, t)
    const audience = audienceFrom(specs, asked)
    const { data: reach } = await api.oneOffReach(audience)
    const etag = etagOf(response)
    return (
      <AdminPage title={notice.title} back={back} badge={badge}>
        <section className="flex flex-col gap-3" aria-label={t('auth:announcementAudience')}>
          <h2 className="text-sm font-medium">{t('auth:announcementAudience')}</h2>
          {!shows(specs, kept) && (
            <p role="alert" className="text-sm text-destructive">
              {t('auth:announcementAudienceLost')}
            </p>
          )}
          <ResourceFilters specs={specs} />
          <p role="status" className="text-sm text-muted-foreground">
            {reach ? t('auth:announcementReach', { count: reach.people }) : t('auth:announcementReachError')}
          </p>
        </section>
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
      </AdminPage>
    )
  }

  const lines = audienceLines(await peopleFilters(api, t), kept, t)
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const facts: [string, string][] = [
    [t('auth:announcementAudience'), lines.join('; ') || t('auth:peopleLabelsEveryone')],
    [t('auth:announcementChannelsLabel'), notice.channels.map((channel) => channelLabel(channel, t)).join(', ')],
    ...(notice.forced ? [[t('auth:announcementReachingLabel'), t('auth:announcementForced')] as [string, string]] : []),
    ...(notice.marketing
      ? [[t('auth:announcementReachingLabel'), t('auth:announcementMarketing')] as [string, string]]
      : []),
    ...(notice.sending_from
      ? [
          [t('auth:announcementColumnSent'), when.format(new Date(notice.sending_from))] as [string, string],
          [t('auth:announcementColumnReached'), String(notice.reached)] as [string, string],
        ]
      : []),
    ...(notice.sent_by_label ? [[t('auth:announcementSentBy'), notice.sent_by_label] as [string, string]] : []),
  ]
  return (
    <AdminPage title={notice.title} back={back} badge={badge}>
      <p className="whitespace-pre-wrap">{notice.body}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {facts.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </AdminPage>
  )
}
