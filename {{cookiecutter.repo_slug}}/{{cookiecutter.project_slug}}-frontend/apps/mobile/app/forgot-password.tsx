{% if cookiecutter.social_login == "excluded" -%}
import { Button, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useForgotPassword } from '@/lib/useForgotPassword'

import { Link } from 'expo-router'

export default function ForgotPassword() {
  const { t } = useTranslation()
  const { email, setEmail, submitting, sent, submit } = useForgotPassword()

  if (sent) {
    return (
      <Screen testID="forgot-password-sent">
        <Heading testID="forgot-password-heading">{t('forgotPasswordSentHeading')}</Heading>
        <Text testID="forgot-password-sent-message">{t('forgotPasswordSentMessage', { email })}</Text>
        <Link href="/login" testID="login-link">
          <Text>{t('backToLoginLink')}</Text>
        </Link>
      </Screen>
    )
  }

  return (
    <Screen testID="forgot-password-form">
      <Heading testID="forgot-password-heading">{t('forgotPasswordHeading')}</Heading>
      <TextField
        testID="email-input"
        placeholder={t('emailPlaceholder')}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Button
        testID="forgot-password-submit"
        labelTestID="forgot-password-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('forgotPasswordSubmitting') : t('forgotPasswordSubmit')}
      />
      <Link href="/login" testID="login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
{%- else -%}
import { Button, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { passwordsSignIn } from '@/lib/socialProviders'
import { useForgotPassword } from '@/lib/useForgotPassword'

import { Link, Redirect } from 'expo-router'

// Reached by a link or a stale route even when nobody signs in with a password.
export default function ForgotPassword() {
  return passwordsSignIn() ? <ForgotPasswordForm /> : <Redirect href="/login" />
}

function ForgotPasswordForm() {
  const { t } = useTranslation()
  const { email, setEmail, submitting, sent, submit } = useForgotPassword()

  if (sent) {
    return (
      <Screen testID="forgot-password-sent">
        <Heading testID="forgot-password-heading">{t('forgotPasswordSentHeading')}</Heading>
        <Text testID="forgot-password-sent-message">{t('forgotPasswordSentMessage', { email })}</Text>
        <Link href="/login" testID="login-link">
          <Text>{t('backToLoginLink')}</Text>
        </Link>
      </Screen>
    )
  }

  return (
    <Screen testID="forgot-password-form">
      <Heading testID="forgot-password-heading">{t('forgotPasswordHeading')}</Heading>
      <TextField
        testID="email-input"
        placeholder={t('emailPlaceholder')}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Button
        testID="forgot-password-submit"
        labelTestID="forgot-password-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('forgotPasswordSubmitting') : t('forgotPasswordSubmit')}
      />
      <Link href="/login" testID="login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
{%- endif %}
