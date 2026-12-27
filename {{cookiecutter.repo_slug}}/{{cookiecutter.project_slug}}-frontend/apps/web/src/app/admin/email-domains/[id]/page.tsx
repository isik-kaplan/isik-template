import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { EmailDomainListForm } from '@/components/app-admin/EmailDomainListForm'

import { sUseTranslation } from '@/i18n'
import { mayChangeSiteSettings } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One list of email domains, changed or deleted by whoever changes the site settings. */
export default async function EmailDomainListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: list, response }] = await Promise.all([api.me(), api.emailDomainList(id)])
  if (!me || !list || !mayChangeSiteSettings(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const etag = etagOf(response)

  const back = { href: '/email-domains', label: t('auth:emailDomainsBack') }
  return (
    <AdminPage title={list.name} back={back}>
      {/* Keyed on the version, so a refresh after somebody else's save shows theirs, not its own. */}
      <EmailDomainListForm key={etag} list={list} etag={etag} />
    </AdminPage>
  )
}
