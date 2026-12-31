import { Button, ErrorText, Heading, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useInvitation } from '@/lib/useInvitation'

import { Link, Redirect } from 'expo-router'

// The emailed invitation, at the website's own path: who sent it and what it carries, to accept into signup or to
// decline. Expired, spent, withdrawn or never issued read alike, as the backend answers them.
export default function InvitationScreen() {
  const { t, i18n } = useTranslation()
  const { authenticated, accept, decline, invitation, declined, error, submitting } = useInvitation()
  // An invitation is for somebody new; the backend refuses whoever is signed in already.
  if (authenticated) return <Redirect href="/(authenticated)/home" />

  const back = (
    <Link href="/login" testID="login-link">
      <Text>{t('backToLoginLink')}</Text>
    </Link>
  )
  if (invitation === undefined) return <Screen testID="invitation-loading">{back}</Screen>
  if (invitation === null) {
    return (
      <Screen testID="invitation-gone">
        <Heading testID="invitation-heading">{t('invitationGoneHeading')}</Heading>
        <Text testID="invitation-gone-message">{t('invitationGone')}</Text>
        {back}
      </Screen>
    )
  }

  let rank: string[] = []
  if (invitation.grants_is_superuser) rank = [t('invitationAsSuperuser')]
  else if (invitation.grants_is_staff) rank = [t('invitationAsStaff')]
  const gives = [
    ...rank,
    ...invitation.grants_groups.map((name) => t('invitationGroup', { name })),
    ...invitation.grants_permissions,
  ]
  const until =
    invitation.expires_at &&
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(invitation.expires_at))

  return (
    <Screen testID="invitation">
      <Heading testID="invitation-heading">
        {invitation.invited_by ? t('invitationHeadingFrom', { name: invitation.invited_by }) : t('invitationHeading')}
      </Heading>
      {gives.length > 0 && (
        <Text testID="invitation-gives">{[t('invitationGives'), ...gives.map((line) => `• ${line}`)].join('\n')}</Text>
      )}
      {invitation.strict_to_email && invitation.email && (
        <Text testID="invitation-address">{t('invitationForAddress', { email: invitation.email })}</Text>
      )}
      {until && <Text testID="invitation-until">{t('invitationUntil', { date: until })}</Text>}
      {declined ? (
        <Text testID="invitation-declined">{t('invitationDeclined')}</Text>
      ) : (
        <>
          {error && <ErrorText testID="invitation-error">{error}</ErrorText>}
          <Button testID="invitation-accept" disabled={submitting} onPress={accept} label={t('invitationAccept')} />
          {/* A join link asked nobody, so there is nothing to decline. */}
          {invitation.kind === 'personal' && (
            <TextButton
              testID="invitation-decline"
              disabled={submitting}
              onPress={decline}
              label={t('invitationDecline')}
            />
          )}
        </>
      )}
      {back}
    </Screen>
  )
}
