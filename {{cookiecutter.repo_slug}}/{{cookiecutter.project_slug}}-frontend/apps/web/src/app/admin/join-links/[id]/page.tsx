import { detailPage } from '@/components/app-admin/pages/detailPage'
import { JoinLinkActions } from '@/components/app-invitations/JoinLinkActions'

import { mayMakeJoinLinks } from '@/lib/access'

import { joinLinks, linkFields, siteOrigin } from '../resource'

/** One join link in full: where it leads, how far it has been used, and who made it. */
export default detailPage(joinLinks, {
  load: siteOrigin,
  actions: ({ me, row: link }) =>
    mayMakeJoinLinks(me) && (
      <JoinLinkActions id={link.id} used={link.redemption_count > 0} revoked={link.is_revoked} gone="/join-links" />
    ),
  fields: (show, { t, more: site }) => [
    ...linkFields(show, t, site),
    show.moment('expires_at', t('auth:invitationsColumnExpires'), t('auth:staffTokensNever')),
    show.text(
      ({ names_issuer }) => (names_issuer ? t('auth:invitationYes') : t('auth:invitationNo')),
      t('auth:joinLinkNamesIssuer')
    ),
    show.text(({ issued_by_name }) => issued_by_name ?? t('auth:invitationIssuerGone'), t('auth:joinLinkMadeBy')),
    show.moment('created_at', t('auth:joinLinkMadeAt')),
  ],
})
