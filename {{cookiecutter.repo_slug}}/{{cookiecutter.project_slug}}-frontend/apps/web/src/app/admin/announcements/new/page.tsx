import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { AnnouncementForm } from '@/components/app-admin/AnnouncementForm'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import type { Asked } from '@/components/app/Filters/filterSpec'

import { sUseTranslation } from '@/i18n'
import { mayForceOneOffNotices, maySendOneOffNotices } from '@/lib/access'
import { audienceFrom, peopleFilters } from '@/lib/peopleFilters'
import { serverApi } from '@/lib/serverApi'

/** A new one-off notice, for the people the address bar's filters find: the People page links here with its own. */
export default async function NewAnnouncementPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySendOneOffNotices(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const specs = await peopleFilters(api, t)
  const audience = audienceFrom(specs, await searchParams)
  const { data: reach } = await api.oneOffReach(audience)

  const back = { href: '/announcements', label: t('auth:announcementsBack') }
  return (
    <AdminPage title={t('auth:announcementNew')} back={back}>
      <section className="flex flex-col gap-3" aria-label={t('auth:announcementAudience')}>
        <h2 className="text-sm font-medium">{t('auth:announcementAudience')}</h2>
        <ResourceFilters specs={specs} />
        <p role="status" className="text-sm text-muted-foreground">
          {reach ? t('auth:announcementReach', { count: reach.people }) : t('auth:announcementReachError')}
        </p>
      </section>
      <AnnouncementForm
        audience={audience}
        people={reach?.people}
        channels={reach?.channels ?? []}
        mayForce={mayForceOneOffNotices(me)}
      />
    </AdminPage>
  )
}
