import { RowLink } from '@/components/app-admin/pages/fields'
import { listPage } from '@/components/app-admin/pages/listPage'

import { labels } from './resource'

/** The labels there are to put on accounts, for whoever reads every account. */
export default listPage(labels, {
  filters: (by) => [by.search()],
  sort: ['name', 'created_at'],
  fields: (show, { t }) => [
    show.own('name', t('auth:adminColumnName')),
    show.note('reason', t('auth:labelReasonLabel'), { wrap: true }),
    {
      label: t('auth:adminPeople'),
      cell: ({ slug }) => (
        <RowLink href={`/people?labels=${encodeURIComponent(slug)}`}>{t('auth:labelSeePeople')}</RowLink>
      ),
    },
  ],
})
