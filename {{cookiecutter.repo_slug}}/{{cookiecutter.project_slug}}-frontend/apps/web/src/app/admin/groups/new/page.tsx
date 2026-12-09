import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { GroupForm } from '@/components/app-admin/GroupForm'

import { sUseTranslation } from '@/i18n'
import { mayChangeGroups } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** A new group, for whoever may grant what it would give. */
export default async function NewGroupPage() {
  const api = await serverApi()
  const [{ data: me }, { data: permissions }] = await Promise.all([api.me(), api.permissions()])
  if (!me || !mayChangeGroups(me)) notFound()
  const { t } = await sUseTranslation(['auth'])

  const back = { href: '/groups', label: t('auth:groupsBack') }
  return (
    <AdminPage title={t('auth:groupNew')} back={back}>
      <GroupForm permissions={permissions ?? []} />
    </AdminPage>
  )
}
