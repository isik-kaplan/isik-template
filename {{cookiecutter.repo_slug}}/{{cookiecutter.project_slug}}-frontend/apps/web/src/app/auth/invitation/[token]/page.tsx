import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'
import { InvitationAnswer } from '@/components/app-invitations/InvitationAnswer'
import { When } from '@/components/app/When'

import { sUseTranslation } from '@/i18n'
import { redirectIfAuthenticated } from '@/lib/getSession'
import { serverApi } from '@/lib/serverApi'
import { HERE } from '@/lib/when'

/** What an invitation's link opens: who sent it and what it carries, to accept into signup or to decline. */
export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  await redirectIfAuthenticated()
  const { token } = await params
  const { t } = await sUseTranslation(['auth'])
  const { data: invitation } = await (await serverApi()).invitationByToken(token)
  const footer = (
    <AuthCardFooterLink href="/auth/login" className="block text-center">
      {t('auth:backToLoginLink')}
    </AuthCardFooterLink>
  )

  // Expired, spent, withdrawn or never issued read alike, as the backend answers them.
  if (!invitation) {
    return (
      <AuthCard title={t('auth:invitationGoneTitle')} footer={footer}>
        <p className="text-muted-foreground text-sm">{t('auth:invitationGone')}</p>
      </AuthCard>
    )
  }

  let rank: string[] = []
  if (invitation.grants_is_superuser) rank = [t('auth:invitationAsSuperuser')]
  else if (invitation.grants_is_staff) rank = [t('auth:invitationAsStaff')]
  const gives = [
    ...rank,
    ...invitation.grants_groups.map((name) => t('auth:invitationGroup', { name })),
    ...invitation.grants_permissions,
  ]

  return (
    <AuthCard
      title={
        invitation.invited_by
          ? t('auth:invitationTitleFrom', { name: invitation.invited_by })
          : t('auth:invitationTitle')
      }
      footer={footer}
    >
      <div className="flex flex-col gap-3 text-sm">
        {gives.length > 0 && (
          <div>
            <p>{t('auth:invitationGives')}</p>
            <ul className="list-disc pl-5">
              {gives.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {invitation.strict_to_email && invitation.email && (
          <p>{t('auth:invitationForAddress', { email: invitation.email })}</p>
        )}
        {invitation.expires_at && (
          <p className="text-muted-foreground">
            <When at={invitation.expires_at} as="date" said={t('auth:invitationUntil', { date: HERE })} />
          </p>
        )}
        <InvitationAnswer token={token} declinable={invitation.kind === 'personal'} />
      </div>
    </AuthCard>
  )
}
