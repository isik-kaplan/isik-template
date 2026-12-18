import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { JoinLinkForm } from '@/components/app-invitations/JoinLinkForm'

import { sUseTranslation } from '@/i18n'
import { mayMakeJoinLinks } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** A new join link, for whoever may make one. */
export default async function NewJoinLinkPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !mayMakeJoinLinks(me)) notFound()
  const { t } = await sUseTranslation(['auth'])

  const back = { href: '/join-links', label: t('auth:joinLinksBack') }
  return (
    <AdminPage title={t('auth:joinLinkNew')} description={t('auth:joinLinkNewHint')} back={back}>
      <JoinLinkForm />
    </AdminPage>
  )
}
