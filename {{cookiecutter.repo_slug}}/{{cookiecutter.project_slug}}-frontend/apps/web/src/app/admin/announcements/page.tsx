import { listPage } from '@/components/app-admin/pages/listPage'

import { announcementStatus } from '@/lib/announcements'

import { announcements } from './resource'

/** What was said once, and what is still being written, for staff and whoever may send. */
export default listPage(announcements, {
  filters: (by, { t }) => [
    by.search(),
    by.one({
      name: 'status',
      label: t('auth:adminColumnStatus'),
      anyLabel: t('auth:peopleFilterAny'),
      options: (['draft', 'sending', 'sent'] as const).map((status) => ({
        value: status,
        label: announcementStatus(status, t),
      })),
    }),
  ],
  sort: ['title', 'sending_from'],
  fields: (show, { t }) => [
    show.own('title', t('auth:announcementTitleLabel'), { wrap: true }),
    show.badge(
      ({ status }) => ({
        label: announcementStatus(status, t),
        variant: status === 'draft' ? 'outline' : 'secondary',
      }),
      t('auth:adminColumnStatus')
    ),
    { ...show.moment('sending_from', t('auth:announcementColumnSent')), className: 'text-muted-foreground' },
    show.note(({ status, reached }) => status !== 'draft' && reached, t('auth:announcementColumnReached')),
  ],
})
