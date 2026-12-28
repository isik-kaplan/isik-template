import { AdminPage } from '@/components/app-admin/AdminPage'
import { AnnouncementAudience } from '@/components/app-admin/AnnouncementAudience'
import { AnnouncementForm } from '@/components/app-admin/AnnouncementForm'
import { visit } from '@/components/app-admin/pages/visit'
import type { Asked } from '@/components/app/Filters/filterSpec'

import { mayForceOneOffNotices, maySendOneOffNotices } from '@/lib/access'
import { audienceFrom, peopleFilters } from '@/lib/peopleFilters'

import { announcements } from '../resource'

/** A new one-off notice, for the people the address bar's filters find: the People page links here with its own. */
export default async function NewAnnouncementPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const { api, me, t } = await visit(maySendOneOffNotices)
  const specs = await peopleFilters(api, t)
  const audience = audienceFrom(specs, await searchParams)
  const { data: reach } = await api.oneOffReach(audience)
  const back = { href: announcements.path, label: t('auth:announcementsBack') }

  return (
    <AdminPage title={t('auth:announcementNew')} back={back}>
      <AnnouncementAudience specs={specs} people={reach?.people} t={t} />
      <AnnouncementForm
        audience={audience}
        people={reach?.people}
        channels={reach?.channels ?? []}
        mayForce={mayForceOneOffNotices(me)}
      />
    </AdminPage>
  )
}
