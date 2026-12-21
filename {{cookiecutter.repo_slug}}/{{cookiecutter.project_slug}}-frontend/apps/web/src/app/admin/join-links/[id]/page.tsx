import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { JoinLinkActions } from '@/components/app-invitations/JoinLinkActions'
import { JoinLinkUrl } from '@/components/app-invitations/JoinLinkUrl'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { sUseTranslation } from '@/i18n'
import { mayMakeJoinLinks, maySeeJoinLinks } from '@/lib/access'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

/** One join link in full: where it leads, how far it has been used, and who made it. */
export default async function JoinLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: link }] = await Promise.all([api.me(), api.joinLink(id)])
  if (!me || !link || !maySeeJoinLinks(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  // The site's own origin: whoever opens the link has no account on admin.
  const site = siblingOrigin(requestOrigin(await headers()), null)
  const back = { href: '/join-links', label: t('auth:joinLinksBack') }

  return (
    <AdminPage
      title={link.label}
      back={back}
      actions={
        mayMakeJoinLinks(me) && (
          <JoinLinkActions id={id} used={link.redemption_count > 0} revoked={link.is_revoked} gone="/join-links" />
        )
      }
    >
      <DetailPanel>
        <DetailRow label={t('auth:joinLinksColumnLink')}>
          {link.is_revoked ? (
            t('auth:joinLinkRevokedStatus')
          ) : (
            <JoinLinkUrl
              url={`${site}/auth/invitation/${link.token}`}
              label={t('auth:joinLinkUrlLabel', { label: link.label })}
            />
          )}
        </DetailRow>
        <DetailRow label={t('auth:joinLinksColumnUses')}>
          {link.max_uses === null
            ? link.redemption_count
            : t('auth:joinLinkUsesOf', { used: link.redemption_count, allowed: link.max_uses })}
        </DetailRow>
        <DetailRow label={t('auth:invitationsColumnExpires')}>
          {link.expires_at ? when.format(new Date(link.expires_at)) : t('auth:staffTokensNever')}
        </DetailRow>
        <DetailRow label={t('auth:joinLinkNamesIssuer')}>
          {link.names_issuer ? t('auth:invitationYes') : t('auth:invitationNo')}
        </DetailRow>
        <DetailRow label={t('auth:joinLinkMadeBy')}>{link.issued_by_name ?? t('auth:invitationIssuerGone')}</DetailRow>
        <DetailRow label={t('auth:joinLinkMadeAt')}>{when.format(new Date(link.created_at))}</DetailRow>
      </DetailPanel>
    </AdminPage>
  )
}
