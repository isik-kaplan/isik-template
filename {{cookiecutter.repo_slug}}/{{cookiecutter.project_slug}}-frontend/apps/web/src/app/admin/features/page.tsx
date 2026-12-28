import { AdminPage } from '@/components/app-admin/AdminPage'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { fieldsFor } from '@/components/app-admin/pages/fields'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'

import { features } from './resource'

type Listed = { name: string; label: string; description?: string; holders?: number }

/** The features the project declares and how many hold each, for staff. Each opens its own page. */
export default async function FeaturesPage() {
  const { api, t, language } = await visit(features.see)
  const [{ data: declared }, { data: baseline }] = await Promise.all([api.declaredFeatures(), api.featureChanges()])
  const everyone = {
    name: 'everyone',
    label: t('auth:featureEveryoneTitle'),
    description: t('auth:featureEveryoneHint'),
  }
  // Only where the project has effects: without one, everyone gets nothing that could be set.
  const rows: Listed[] = [...(baseline?.effects.length ? [everyone] : []), ...(declared ?? [])]
  const show = fieldsFor<Listed>(language, ({ name }) => `/features/${encodeURIComponent(name)}`)

  return (
    <AdminPage title={t('auth:featuresTitle')} description={t('auth:featuresHint')}>
      <TablePanel title={t('auth:featuresDeclaredTitle')}>
        <RowTable
          rows={rows}
          keyOf={(feature) => feature.name}
          empty={t('auth:featuresEmpty')}
          fields={[
            show.own('label', t('auth:featuresColumnFeature'), {
              under: ({ description }) => description && <span className="text-muted-foreground">{description}</span>,
            }),
            {
              label: t('auth:featuresColumnHolders'),
              head: 'text-right',
              className: 'text-right tabular-nums',
              cell: ({ holders }) => holders,
            },
          ]}
          t={t}
        />
      </TablePanel>
    </AdminPage>
  )
}
