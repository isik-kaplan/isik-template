import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { LabelForm } from '@/components/app-admin/LabelForm'

import { sUseTranslation } from '@/i18n'
import { mayManagePeople } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** A new label, for whoever manages accounts. */
export default async function NewLabelPage() {
  const { data: me } = await (await serverApi()).me()
  if (!me || !mayManagePeople(me)) notFound()
  const { t } = await sUseTranslation(['auth'])

  const back = { href: '/labels', label: t('auth:labelsBack') }
  return (
    <AdminPage title={t('auth:labelNew')} back={back}>
      <LabelForm />
    </AdminPage>
  )
}
