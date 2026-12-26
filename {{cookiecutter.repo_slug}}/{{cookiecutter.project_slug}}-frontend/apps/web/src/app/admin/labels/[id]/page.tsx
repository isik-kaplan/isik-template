import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { LabelForm } from '@/components/app-admin/LabelForm'

import { sUseTranslation } from '@/i18n'
import { mayManagePeople } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One label, changed or deleted by whoever manages accounts. */
export default async function LabelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: label, response }] = await Promise.all([api.me(), api.label(id)])
  if (!me || !label || !mayManagePeople(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const etag = etagOf(response)

  const back = { href: '/labels', label: t('auth:labelsBack') }
  return (
    <AdminPage title={label.name} back={back}>
      {/* Keyed on the version, so a refresh after somebody else's save shows theirs, not its own. */}
      <LabelForm key={etag} label={label} etag={etag} />
    </AdminPage>
  )
}
