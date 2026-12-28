import { GroupsBulkActions } from '@/components/app-admin/GroupsBulkActions'
import { listPage } from '@/components/app-admin/pages/listPage'

import { mayChangeGroups } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'

import { groups } from './resource'

/** Every group and what it gives, for whoever reads every account. */
export default listPage(groups, {
  load: async ({ api }) => (await api.permissions()).data,
  filters: (by) => [by.search()],
  sort: ['name', 'created_at'],
  fields: (show, { t, more: declared }) => [
    show.own('name', t('auth:adminColumnName')),
    show.note(
      ({ permissions }) => permissionLabels(permissions, declared).join(' · ') || t('auth:groupGivesNothing'),
      t('auth:adminColumnPermissions')
    ),
  ],
  bulk: { may: mayChangeGroups, acts: () => <GroupsBulkActions /> },
})
