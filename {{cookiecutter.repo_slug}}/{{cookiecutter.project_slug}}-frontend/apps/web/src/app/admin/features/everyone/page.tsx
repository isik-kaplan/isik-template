import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { FeatureChangesForm } from '@/components/app-admin/FeatureChangesForm'
import { TablePanel } from '@/components/app/TablePanel'

import { sUseTranslation } from '@/i18n'
import { mayGrantFeatures, maySeeFeatures } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** What everybody gets who holds no feature. Its address is taken before `[name]`'s, so no feature can be called this. */
export default async function EveryonePage() {
  const api = await serverApi()
  const [{ data: me }, { data: baseline }] = await Promise.all([api.me(), api.featureChanges()])
  if (!me || !maySeeFeatures(me) || !baseline?.effects.length) notFound()
  const { t } = await sUseTranslation(['auth'])
  const back = { href: '/features', label: t('auth:featuresBack') }

  return (
    <AdminPage title={t('auth:featureEveryoneTitle')} description={t('auth:featureEveryoneHint')} back={back}>
      <TablePanel title={t('auth:featureEveryoneValues')}>
        {/* Keyed by what was read, so a save's fresh rows replace what the form holds. */}
        <FeatureChangesForm key={JSON.stringify(baseline)} changes={baseline} mayChange={mayGrantFeatures(me)} />
      </TablePanel>
    </AdminPage>
  )
}
