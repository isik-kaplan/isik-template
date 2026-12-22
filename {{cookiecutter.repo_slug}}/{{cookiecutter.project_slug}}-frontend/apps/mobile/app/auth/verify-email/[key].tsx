import { useState } from 'react'

import { Button, ErrorText, Heading, Screen, Text } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { afterLink, linkTaken } from '@/lib/linkAnswer'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { Link, router, useLocalSearchParams } from 'expo-router'

// The emailed confirmation link, at the website's own path. A button, not on open: a mail scanner opening the link
// must not confirm the address for its owner.
export default function VerifyEmail() {
  const { t } = useTranslation()
  const { key } = useLocalSearchParams<{ key: string }>()
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  async function confirm() {
    setError(undefined)
    setSubmitting(true)
    try {
      const { error: answer, response } = await getAuthApi().verifyEmail(key)
      if (linkTaken(response, answer)) {
        router.replace(afterLink(response, answer))
        return
      }
      setError(tooManyRequestsMessage(t, response) ?? t('verifyEmailError'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Screen testID="verify-email">
      <Heading testID="verify-email-heading">{t('verifyEmailHeading')}</Heading>
      {error && <ErrorText testID="verify-email-error">{error}</ErrorText>}
      <Button
        testID="verify-email-submit"
        labelTestID="verify-email-submit-label"
        disabled={submitting}
        onPress={confirm}
        label={submitting ? t('verifyEmailSubmitting') : t('verifyEmailSubmit')}
      />
      <Link href="/login" testID="login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
