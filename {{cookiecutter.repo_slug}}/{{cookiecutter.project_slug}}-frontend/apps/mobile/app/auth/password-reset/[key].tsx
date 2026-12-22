import { useState } from 'react'

import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { afterLink, linkTaken } from '@/lib/linkAnswer'
import { getAuthApi } from '@/lib/session'
{%- if cookiecutter.social_login != "excluded" %}
import { passwordsSignIn } from '@/lib/socialProviders'
{%- endif %}
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { Link, {% if cookiecutter.social_login != "excluded" %}Redirect, {% endif %}router, useLocalSearchParams } from 'expo-router'

// The emailed reset link, at the website's own path: the app opens it in place of the website when installed.
{%- if cookiecutter.social_login != "excluded" %}
export default function PasswordReset() {
  return passwordsSignIn() ? <ResetPasswordForm /> : <Redirect href="/login" />
}

function ResetPasswordForm() {
{%- else %}
export default function PasswordReset() {
{%- endif %}
  const { t } = useTranslation()
  const { key } = useLocalSearchParams<{ key: string }>()
  const [password, setPassword] = useState('')
  const [passwordAgain, setPasswordAgain] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    setError(undefined)
    if (password.length < 12) {
      setError(t('resetPasswordTooShort'))
      return
    }
    // Typed twice, so a slip of the finger doesn't become a password nobody knows.
    if (passwordAgain !== password) {
      setError(t('profilePasswordMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const { error: answer, response } = await getAuthApi().resetPassword(key, password)
      if (linkTaken(response, answer)) {
        router.replace(afterLink(response, answer))
        return
      }
      setError(tooManyRequestsMessage(t, response) ?? errorsOf(answer)?.[0]?.message ?? t('resetPasswordError'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Screen testID="password-reset-form">
      <Heading testID="password-reset-heading">{t('resetPasswordHeading')}</Heading>
      <TextField
        testID="password-input"
        placeholder={t('resetPasswordPlaceholder')}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      <TextField
        testID="password-again-input"
        placeholder={t('resetPasswordAgainPlaceholder')}
        secureTextEntry
        value={passwordAgain}
        onChangeText={setPasswordAgain}
      />
      {error && <ErrorText testID="password-reset-error">{error}</ErrorText>}
      <Button
        testID="password-reset-submit"
        labelTestID="password-reset-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('resetPasswordSubmitting') : t('resetPasswordSubmit')}
      />
      <Link href="/login" testID="login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
