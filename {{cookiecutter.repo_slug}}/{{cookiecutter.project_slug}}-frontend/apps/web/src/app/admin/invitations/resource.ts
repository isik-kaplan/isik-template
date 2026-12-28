import { resource } from '@/components/app-admin/pages/resource'

import type { Translate } from '@/i18n/config'
import { mayInvite, maySeeInvitations } from '@/lib/access'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type Invitation = ApiType<'DirectInvitation'>

export const invitations = resource({
  list: 'invitations',
  one: (api, id) => api.invitation(id),
  path: '/invitations',
  see: maySeeInvitations,
  change: mayInvite,
  named: (invitation) => invitation.email,
  words: (t) => ({
    title: t('auth:invitationsTitle'),
    hint: t('auth:invitationsHint'),
    empty: t('auth:invitationsEmpty'),
    noMatches: t('auth:invitationsNoMatches'),
    search: t('auth:invitationsSearchPlaceholder'),
    back: t('auth:invitationsBack'),
    create: t('auth:invitationNew'),
    createHint: t('auth:invitationNewHint'),
  }),
})

export const statuses = (t: Translate) => ({
  pending: t('auth:invitationPending'),
  accepted: t('auth:invitationAccepted'),
  declined: t('auth:invitationDeclinedStatus'),
})

/** Where an invitation stands, in words. */
export const standing = ({ expired, status }: Invitation, t: Translate) =>
  expired ? t('auth:invitationExpired') : statuses(t)[status]

/** The rank accepting it gives. A superuser is staff's superset, so it is named alone. */
export function rank(invitation: Invitation, t: Translate) {
  if (invitation.grants_is_superuser) return t('auth:invitationGivesSuperuser')
  return invitation.grants_is_staff ? t('auth:invitationGivesStaff') : undefined
}

/** Only one still waiting can be withdrawn. */
export const isPending = ({ status }: Invitation) => status === 'pending'
