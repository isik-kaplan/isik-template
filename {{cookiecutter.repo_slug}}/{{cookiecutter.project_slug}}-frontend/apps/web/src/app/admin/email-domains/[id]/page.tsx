import { EmailDomainListForm } from '@/components/app-admin/EmailDomainListForm'
import { detailPage } from '@/components/app-admin/pages/detailPage'

import { mayChangeSiteSettings } from '@/lib/access'

import { emailDomainLists } from '../resource'

/** One list of email domains, changed or deleted by whoever changes the site settings. */
export default detailPage(emailDomainLists, {
  see: mayChangeSiteSettings,
  // Keyed on the version, so a refresh after somebody else's save shows theirs, not its own.
  children: ({ row, etag }) => <EmailDomainListForm key={etag} list={row} etag={etag} />,
})
