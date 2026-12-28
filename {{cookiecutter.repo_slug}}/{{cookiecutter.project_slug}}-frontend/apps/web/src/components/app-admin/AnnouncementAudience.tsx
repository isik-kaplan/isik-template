import type React from 'react'

import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import type { FilterSpec } from '@/components/app/Filters/filterSpec'

import type { Translate } from '@/i18n/config'
import type { PeopleQuery } from '@/lib/peopleFilters'

/** Who a one-off notice is for: the People filters, and how many people they find. */
export function AnnouncementAudience({
  specs,
  people,
  children,
  t,
}: {
  specs: FilterSpec<PeopleQuery>[]
  people?: number
  children?: React.ReactNode
  t: Translate
}) {
  return (
    <section className="flex flex-col gap-3" aria-label={t('auth:announcementAudience')}>
      <h2 className="text-sm font-medium">{t('auth:announcementAudience')}</h2>
      {children}
      <ResourceFilters specs={specs} />
      <p role="status" className="text-sm text-muted-foreground">
        {people === undefined ? t('auth:announcementReachError') : t('auth:announcementReach', { count: people })}
      </p>
    </section>
  )
}
