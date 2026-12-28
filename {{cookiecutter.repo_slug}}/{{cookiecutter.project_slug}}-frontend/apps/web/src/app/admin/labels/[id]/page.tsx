import { LabelForm } from '@/components/app-admin/LabelForm'
import { detailPage } from '@/components/app-admin/pages/detailPage'

import { mayManagePeople } from '@/lib/access'

import { labels } from '../resource'

/** One label, changed or deleted by whoever manages accounts. */
export default detailPage(labels, {
  see: mayManagePeople,
  // Keyed on the version, so a refresh after somebody else's save shows theirs, not its own.
  children: ({ row, etag }) => <LabelForm key={etag} label={row} etag={etag} />,
})
