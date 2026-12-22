import { useEffect, useState } from 'react'

import { Button, ErrorText, Heading, Screen, Text, TextButton } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { carryInvitation } from '@/lib/invitation'
import { useAuthenticated } from '@/lib/useAuthenticated'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import { Link, Redirect, router, useLocalSearchParams } from 'expo-router'

type Invitation = ApiType<'InvitationSeenByHolder'>

// The emailed invitation, at the website's own path: who sent it and what it carries, to accept into signup or to
// decline. Expired, spent, withdrawn or never issued read alike, as the backend answers them.
export default function InvitationScreen() {
  const { t, i18n } = useTranslation()
  const { token } = useLocalSearchParams<{ token: string }>()
  const authenticated = useAuthenticated()
  const [invitation, setInvitation] = useState<Invitation | null | undefined>()
  const [declined, setDeclined] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .invitationByToken(token)
      .then(({ data }) => {
        if (isMounted()) setInvitation(data ?? null)
      })
  }, [token, isMounted])

  // An invitation is for somebody new; the backend refuses whoever is signed in already.
  if (authenticated) return <Redirect href="/(authenticated)/home" />

  async function accept() {
    await carryInvitation(token)
    router.push('/signup')
  }

  async function decline() {
    setSubmitting(true)
    const { response } = await getApi().declineInvitation(token)
    if (!isMounted()) return
    setSubmitting(false)
    if (response.ok) setDeclined(true)
    else setError(t('invitationGone'))
  }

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

  let rank: string | null = null
  if (invitation.grants_is_superuser) rank = t('invitationAsSuperuser')
  else if (invitation.grants_is_staff) rank = t('invitationAsStaff')
  const until =
    invitation.expires_at &&
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(invitation.expires_at))

  return (
    <Screen testID="invitation">
      <Heading testID="invitation-heading">
        {invitation.invited_by ? t('invitationHeadingFrom', { name: invitation.invited_by }) : t('invitationHeading')}
      </Heading>
      {rank && <Text testID="invitation-rank">{rank}</Text>}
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
