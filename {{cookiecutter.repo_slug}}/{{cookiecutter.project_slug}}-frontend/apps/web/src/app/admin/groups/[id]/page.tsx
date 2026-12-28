import { GroupForm } from '@/components/app-admin/GroupForm'
import { detailPage } from '@/components/app-admin/pages/detailPage'

import { mayChangeGroups } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'

import { groups } from '../resource'

/** One group: what it gives, changed by whoever may grant it. */
export default detailPage(groups, {
  load: async ({ api }) => (await api.permissions()).data,
  children: ({ me, t, row: group, etag, more: permissions }) =>
    mayChangeGroups(me) ? (
      // Keyed on the version, so a refresh after somebody else's save shows theirs, not its own.
      <GroupForm key={etag} group={group} etag={etag} permissions={permissions ?? []} />
    ) : (
      <p className="text-sm text-muted-foreground">
        {permissionLabels(group.permissions, permissions).join(' · ') || t('auth:groupGivesNothing')}
      </p>
    ),
})
