import { listPage } from '@/components/app-admin/pages/listPage'
import { JoinLinkActions } from '@/components/app-invitations/JoinLinkActions'
import { JoinLinksBulkActions } from '@/components/app-invitations/JoinLinksBulkActions'

import { mayMakeJoinLinks } from '@/lib/access'

import { joinLinks, linkFields, siteOrigin } from './resource'

/** Links anybody holding one may sign up through: staff read, whoever may make them revokes and deletes them. */
export default listPage(joinLinks, {
  load: siteOrigin,
  filters: (by, { t }) => [
    by.search(),
    by.boolean({
      name: 'is_revoked',
      label: t('auth:joinLinksRevokedFilter'),
      anyLabel: t('auth:peopleFilterAny'),
      yes: t('auth:joinLinkRevokedStatus'),
      no: t('auth:joinLinkOpenStatus'),
    }),
  ],
  sort: ['created_at', 'expires_at', 'label'],
  fields: (show, { me, t, more: site }) => [
    show.own('label', t('auth:joinLinksColumnLabel')),
    ...linkFields(show, t, site),
    show.day('expires_at', t('auth:invitationsColumnExpires'), t('auth:staffTokensNever')),
    mayMakeJoinLinks(me) && {
      cell: (link) => <JoinLinkActions id={link.id} used={link.redemption_count > 0} revoked={link.is_revoked} />,
    },
  ],
  // A revoked link stays shut, so only open ones are picked.
  bulk: { may: mayMakeJoinLinks, only: (link) => !link.is_revoked, acts: () => <JoinLinksBulkActions /> },
})
