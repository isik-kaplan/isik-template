import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { WithdrawInvitationButton } from '@/components/app-invitations/WithdrawInvitationButton'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { sUseTranslation } from '@/i18n'
import { mayInvite, maySeeInvitations } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'
import { serverApi } from '@/lib/serverApi'

/** One invitation in full: everything accepting it gives, where it stands, and who sent it. */
export default async function InvitationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: invitation }] = await Promise.all([api.me(), api.invitation(id)])
  if (!me || !invitation || !maySeeInvitations(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const [{ data: permissions }, groups] = await Promise.all([
    api.permissions(),
    invitation.grants_groups.length
      ? api.groups({ id__in: invitation.grants_groups, page_size: invitation.grants_groups.length })
      : undefined,
  ])
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  // A group the asker may not read, or since deleted, still counts.
  const named = (id: string) =>
    groups?.data?.results?.find((group) => group.id === id)?.name ?? t('auth:invitationGroupHidden')
  const back = { href: '/invitations', label: t('auth:invitationsBack') }
  // A superuser is staff's superset, so it is named alone.
  let rank = t('auth:invitationRankNone')
  if (invitation.grants_is_superuser) rank = t('auth:invitationGivesSuperuser')
  else if (invitation.grants_is_staff) rank = t('auth:invitationGivesStaff')
  const standing = invitation.expired
    ? t('auth:invitationExpired')
    : {
        pending: t('auth:invitationPending'),
        accepted: t('auth:invitationAccepted'),
        declined: t('auth:invitationDeclinedStatus'),
      }[invitation.status]

  return (
    <AdminPage
      title={invitation.email}
      back={back}
      actions={mayInvite(me) && invitation.status === 'pending' && <WithdrawInvitationButton id={id} />}
    >
      <DetailPanel>
        <DetailRow label={t('auth:invitationsColumnStatus')}>{standing}</DetailRow>
        <DetailRow label={t('auth:invitationRank')}>{rank}</DetailRow>
        <DetailRow label={t('auth:invitationPermissions')}>
          {permissionLabels(invitation.grants_permissions, permissions).join(' · ') || t('auth:invitationNone')}
        </DetailRow>
        <DetailRow label={t('auth:invitationGroups')}>
          {invitation.grants_groups.length ? invitation.grants_groups.map(named).join(' · ') : t('auth:invitationNone')}
        </DetailRow>
        <DetailRow label={t('auth:invitationStrict')}>
          {invitation.strict_to_email ? t('auth:invitationYes') : t('auth:invitationNo')}
        </DetailRow>
        <DetailRow label={t('auth:invitationsColumnIssuedBy')}>
          {invitation.issued_by_name ?? t('auth:invitationIssuerGone')}
        </DetailRow>
        <DetailRow label={t('auth:invitationSentAt')}>{when.format(new Date(invitation.created_at))}</DetailRow>
        <DetailRow label={t('auth:invitationsColumnExpires')}>
          {invitation.expires_at ? when.format(new Date(invitation.expires_at)) : t('auth:staffTokensNever')}
        </DetailRow>
        {invitation.accepted_by && (
          <DetailRow label={t('auth:invitationAcceptedBy')}>
            <Link href={`/people/${invitation.accepted_by}`} className="hover:underline">
              {invitation.accepted_by_name}
            </Link>
          </DetailRow>
        )}
      </DetailPanel>
    </AdminPage>
  )
}
