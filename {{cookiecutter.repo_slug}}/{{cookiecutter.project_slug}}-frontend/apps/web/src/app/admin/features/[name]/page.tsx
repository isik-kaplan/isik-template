import { FeatureChangesForm } from '@/components/app-admin/FeatureChangesForm'
import { GrantFeatureForm } from '@/components/app-admin/GrantFeatureForm'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { listing } from '@/components/app-admin/pages/listing'
import { rowsOf } from '@/components/app-admin/pages/resource'
import { TablePanel } from '@/components/app/TablePanel'

import { mayGrantFeatures } from '@/lib/access'
import { grantSourceLabel, grantStatusLabel } from '@/lib/featureGrants'

import { features } from '../resource'

const grants = (holders: number) =>
  rowsOf({
    list: 'featureGrants',
    words: (t) => ({
      title: t('auth:featureHoldersTitle', { count: holders }),
      empty: t('auth:featureGrantsEmpty'),
      noMatches: t('auth:featureGrantsNoMatches'),
    }),
  })

/** One declared feature: what it is, and every grant of it a page at a time, for staff. */
export default detailPage(features, {
  load: async ({ api, id }) => (await api.featureChanges(id)).data,
  hint: ({ row }) => row.description,
  actions: ({ me, row }) => mayGrantFeatures(me) && <GrantFeatureForm declared={[row]} />,
  children: async (page) => {
    const { me, t, row, more: changes } = page
    const { body } = await listing(
      grants(row.holders),
      page,
      {
        filters: (by) => [
          by.one({
            name: 'status',
            label: t('auth:featureGrantsColumnStatus'),
            anyLabel: t('auth:peopleFilterAny'),
            options: [
              { value: 'active', label: t('auth:featureGrantStatusActive') },
              { value: 'revoked', label: t('auth:featureGrantStatusRevoked') },
            ],
          }),
        ],
        fields: (show) => [
          show.person(({ holder: id, holder_email: name }) => ({ id, name }), t('auth:featureGrantsColumnPerson'), {
            strong: true,
          }),
          show.note(({ source }) => grantSourceLabel(source, t), t('auth:featureGrantsColumnSource')),
          show.day('expires_at', t('auth:featureGrantsColumnUntil'), t('auth:featureGrantsForever')),
          show.badge(
            ({ status }) => ({
              label: grantStatusLabel(status, t),
              variant: status === 'active' ? 'secondary' : 'outline',
            }),
            t('auth:featureGrantsColumnStatus')
          ),
        ],
      },
      { where: { feature__name: row.name } }
    )
    return (
      <>
        {changes && (
          <TablePanel title={t('auth:featureChangesTitle')}>
            {/* Keyed by what was read, so a save's fresh rows replace what the form holds. */}
            <FeatureChangesForm key={JSON.stringify(changes)} changes={changes} mayChange={mayGrantFeatures(me)} />
          </TablePanel>
        )}
        {body}
      </>
    )
  },
})
