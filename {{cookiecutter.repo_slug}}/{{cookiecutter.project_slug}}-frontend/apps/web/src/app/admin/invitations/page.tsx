import { listPage } from '@/components/app-admin/pages/listPage'
import { InvitationsBulkActions } from '@/components/app-invitations/InvitationsBulkActions'
import { WithdrawInvitationButton } from '@/components/app-invitations/WithdrawInvitationButton'

import type { Translate } from '@/i18n/config'
import { mayInvite } from '@/lib/access'

import { type Invitation, invitations, isPending, rank, standing, statuses } from './resource'

/** What accepting it gives, counted and not listed: the invitation's own page names each one. */
function carries(invitation: Invitation, t: Translate) {
  const permissions = invitation.grants_permissions.length
  const groups = invitation.grants_groups.length
  return (
    [
      rank(invitation, t),
      permissions > 0 && t('auth:invitationPermissionCount', { count: permissions }),
      groups > 0 && t('auth:invitationGroupCount', { count: groups }),
    ]
      .filter(Boolean)
      .join(' · ') || t('auth:invitationCarriesNothing')
  )
}

/** Everybody invited by email, newest first: staff read, whoever may invite sends and withdraws. */
export default listPage(invitations, {
  filters: (by, { t }) => [
    by.search(),
    by.one({
      name: 'status',
      label: t('auth:invitationsStatusFilter'),
      anyLabel: t('auth:peopleFilterAny'),
      options: (['pending', 'accepted', 'declined'] as const).map((value) => ({ value, label: statuses(t)[value] })),
    }),
  ],
  sort: ['created_at', 'expires_at', 'email'],
  fields: (show, { me, t }) => [
    show.own('email', t('auth:invitationsColumnEmail')),
    show.note((invitation) => carries(invitation, t), t('auth:invitationsColumnCarries')),
    show.text((invitation) => standing(invitation, t), t('auth:invitationsColumnStatus')),
    show.text(
      ({ issued_by_name }) => issued_by_name ?? t('auth:invitationIssuerGone'),
      t('auth:invitationsColumnIssuedBy')
    ),
    show.day('expires_at', t('auth:invitationsColumnExpires'), t('auth:staffTokensNever')),
    mayInvite(me) && {
      className: 'text-right',
      cell: (invitation) => isPending(invitation) && <WithdrawInvitationButton id={invitation.id} />,
    },
  ],
  bulk: { may: mayInvite, only: isPending, acts: () => <InvitationsBulkActions /> },
})
