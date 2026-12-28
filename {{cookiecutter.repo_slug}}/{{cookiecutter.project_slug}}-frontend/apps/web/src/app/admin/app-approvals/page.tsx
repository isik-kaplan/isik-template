import { listPage } from '@/components/app-admin/pages/listPage'
import { ApplicationStatusBadge } from '@/components/app-applications/ApplicationStatusBadge'

import { approvalLabel } from '@/lib/applicationApproval'

import { applicationReviews } from './resource'

/** Every application, waiting ones first, for the superusers who approve and withdraw them. */
export default listPage(applicationReviews, {
  filters: (by, { t }) => [
    by.search(),
    by.one({
      name: 'approval',
      label: t('auth:applicationReviewsFilter'),
      anyLabel: t('auth:applicationReviewsFilterAny'),
      options: (['pending', 'approved', 'disabled', 'withdrawn'] as const).map((approval) => ({
        value: approval,
        label: approvalLabel(approval, t),
      })),
    }),
  ],
  sort: ['name', 'approval', 'created'],
  fields: (show, { t }) => [
    show.own('name', t('auth:adminColumnName')),
    {
      name: 'approval',
      label: t('auth:adminColumnStatus'),
      cell: ({ approval }) => <ApplicationStatusBadge approval={approval} label={approvalLabel(approval, t)} />,
    },
    show.text('owner', t('auth:adminColumnOwner')),
  ],
})
