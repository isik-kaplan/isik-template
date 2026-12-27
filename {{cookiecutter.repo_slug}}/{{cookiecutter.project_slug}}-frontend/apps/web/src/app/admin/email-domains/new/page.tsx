import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { EmailDomainListForm } from '@/components/app-admin/EmailDomainListForm'

import { sUseTranslation } from '@/i18n'
import { mayChangeSiteSettings } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** A new list of email domains, for whoever changes the site settings. */
export default async function NewEmailDomainListPage() {
  const { data: me } = await (await serverApi()).me()
  if (!me || !mayChangeSiteSettings(me)) notFound()
  const { t } = await sUseTranslation(['auth'])

  const back = { href: '/email-domains', label: t('auth:emailDomainsBack') }
  return (
    <AdminPage title={t('auth:emailDomainsNew')} back={back}>
      <EmailDomainListForm />
    </AdminPage>
  )
}
