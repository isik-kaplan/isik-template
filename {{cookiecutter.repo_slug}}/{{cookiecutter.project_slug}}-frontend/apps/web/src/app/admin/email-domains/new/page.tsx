import { EmailDomainListForm } from '@/components/app-admin/EmailDomainListForm'
import { newPage } from '@/components/app-admin/pages/newPage'

import { emailDomainLists } from '../resource'

/** A new list of email domains, for whoever changes the site settings. */
export default newPage(emailDomainLists, () => <EmailDomainListForm />)
