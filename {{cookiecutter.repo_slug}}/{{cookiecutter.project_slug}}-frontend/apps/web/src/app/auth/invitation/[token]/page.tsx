import { AuthCard, AuthCardFooterLink } from '@/components/app-auth/AuthCard'
import { InvitationAnswer } from '@/components/app-invitations/InvitationAnswer'

import { sUseTranslation } from '@/i18n'
import { redirectIfAuthenticated } from '@/lib/getSession'
import { serverApi } from '@/lib/serverApi'

/** What an invitation's link opens: who sent it and what it carries, to accept into signup or to decline. */
export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  await redirectIfAuthenticated()
  const { token } = await params
  const { t, i18n } = await sUseTranslation(['auth'])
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

  let rank = null
  if (invitation.grants_is_superuser) rank = t('auth:invitationAsSuperuser')
  else if (invitation.grants_is_staff) rank = t('auth:invitationAsStaff')
  const until =
    invitation.expires_at &&
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(invitation.expires_at))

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
        {rank && <p>{rank}</p>}
        {invitation.strict_to_email && invitation.email && (
          <p>{t('auth:invitationForAddress', { email: invitation.email })}</p>
        )}
        {until && <p className="text-muted-foreground">{t('auth:invitationUntil', { date: until })}</p>}
        <InvitationAnswer token={token} declinable={invitation.kind === 'personal'} />
      </div>
    </AuthCard>
  )
}
