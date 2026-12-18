import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { InviteForm } from '@/components/app-invitations/InviteForm'

import { sUseTranslation } from '@/i18n'
import { mayInvite } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** Inviting somebody by email, for whoever may; what they arrive holding is capped by what the inviter may grant. */
export default async function NewInvitationPage() {
  const api = await serverApi()
  const [{ data: me }, { data: permissions }] = await Promise.all([api.me(), api.permissions()])
  if (!me || !mayInvite(me)) notFound()
  const { t } = await sUseTranslation(['auth'])

  const back = { href: '/invitations', label: t('auth:invitationsBack') }
  return (
    <AdminPage title={t('auth:invitationNew')} description={t('auth:invitationNewHint')} back={back}>
      <InviteForm permissions={permissions ?? []} />
    </AdminPage>
  )
}
