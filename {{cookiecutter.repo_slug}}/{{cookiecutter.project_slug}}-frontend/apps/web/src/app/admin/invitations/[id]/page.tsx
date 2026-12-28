import { detailPage } from '@/components/app-admin/pages/detailPage'
import { WithdrawInvitationButton } from '@/components/app-invitations/WithdrawInvitationButton'

import { mayInvite } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'

import { invitations, isPending, rank, standing } from '../resource'

/** One invitation in full: everything accepting it gives, where it stands, and who sent it. */
export default detailPage(invitations, {
  load: async ({ api, row: { grants_groups: ids } }) => {
    const [{ data: permissions }, groups] = await Promise.all([
      api.permissions(),
      ids.length ? api.groups({ id__in: ids, page_size: ids.length }) : undefined,
    ])
    return { permissions, groups: groups?.data?.results }
  },
  actions: ({ me, row }) => mayInvite(me) && isPending(row) && <WithdrawInvitationButton id={row.id} />,
  fields: (show, { t, more: { permissions, groups }, row }) => {
    // A group the asker may not read, or since deleted, still counts.
    const named = (id: string) => groups?.find((group) => group.id === id)?.name ?? t('auth:invitationGroupHidden')
    return [
      show.text((invitation) => standing(invitation, t), t('auth:invitationsColumnStatus')),
      show.text((invitation) => rank(invitation, t) ?? t('auth:invitationRankNone'), t('auth:invitationRank')),
      show.text(
        ({ grants_permissions }) =>
          permissionLabels(grants_permissions, permissions).join(' · ') || t('auth:invitationNone'),
        t('auth:invitationPermissions')
      ),
      show.text(
        ({ grants_groups }) => grants_groups.map(named).join(' · ') || t('auth:invitationNone'),
        t('auth:invitationGroups')
      ),
      show.text(
        ({ strict_to_email }) => (strict_to_email ? t('auth:invitationYes') : t('auth:invitationNo')),
        t('auth:invitationStrict')
      ),
      show.text(
        ({ issued_by_name }) => issued_by_name ?? t('auth:invitationIssuerGone'),
        t('auth:invitationsColumnIssuedBy')
      ),
      show.moment('created_at', t('auth:invitationSentAt')),
      show.moment('expires_at', t('auth:invitationsColumnExpires'), t('auth:staffTokensNever')),
      row.accepted_by &&
        show.person(({ accepted_by: id, accepted_by_name: name }) => ({ id, name }), t('auth:invitationAcceptedBy')),
    ]
  },
})
