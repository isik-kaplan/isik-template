{% if cookiecutter.social_login == "excluded" -%}
import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useChangePassword } from '@/lib/useChangePassword'

export default function ProfilePassword() {
  const { t } = useTranslation()
  const {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    newPasswordAgain,
    setNewPasswordAgain,
    error,
    success,
    submitting,
    submit,
  } = useChangePassword()

  return (
    <Screen testID="profile-password-form" back>
      <Heading testID="profile-password-heading">{t('profilePasswordHeading')}</Heading>
      <TextField
        testID="current-password-input"
        placeholder={t('profilePasswordCurrentPlaceholder')}
        secureTextEntry
        value={currentPassword}
        onChangeText={setCurrentPassword}
      />
      <TextField
        testID="new-password-input"
        placeholder={t('profilePasswordNewPlaceholder')}
        secureTextEntry
        value={newPassword}
        onChangeText={setNewPassword}
      />
      <TextField
        testID="new-password-again-input"
        placeholder={t('profilePasswordAgainPlaceholder')}
        secureTextEntry
        value={newPasswordAgain}
        onChangeText={setNewPasswordAgain}
      />
      {error && <ErrorText testID="profile-password-error">{error}</ErrorText>}
      {success && <Text testID="profile-password-success">{t('profilePasswordSuccess')}</Text>}
      <Button
        testID="profile-password-submit"
        labelTestID="profile-password-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('profilePasswordSubmitting') : t('profilePasswordSubmit')}
      />
    </Screen>
  )
}
{%- else -%}
import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { passwordsSignIn } from '@/lib/socialProviders'
import { useChangePassword } from '@/lib/useChangePassword'

import { Redirect } from 'expo-router'

export default function ProfilePassword() {
  return passwordsSignIn() ? <ChangePasswordForm /> : <Redirect href="/profile" />
}

function ChangePasswordForm() {
  const { t } = useTranslation()
  const {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    newPasswordAgain,
    setNewPasswordAgain,
    error,
    success,
    submitting,
    submit,
  } = useChangePassword()

  return (
    <Screen testID="profile-password-form" back>
      <Heading testID="profile-password-heading">{t('profilePasswordHeading')}</Heading>
      <TextField
        testID="current-password-input"
        placeholder={t('profilePasswordCurrentPlaceholder')}
        secureTextEntry
        value={currentPassword}
        onChangeText={setCurrentPassword}
      />
      <TextField
        testID="new-password-input"
        placeholder={t('profilePasswordNewPlaceholder')}
        secureTextEntry
        value={newPassword}
        onChangeText={setNewPassword}
      />
      <TextField
        testID="new-password-again-input"
        placeholder={t('profilePasswordAgainPlaceholder')}
        secureTextEntry
        value={newPasswordAgain}
        onChangeText={setNewPasswordAgain}
      />
      {error && <ErrorText testID="profile-password-error">{error}</ErrorText>}
      {success && <Text testID="profile-password-success">{t('profilePasswordSuccess')}</Text>}
      <Button
        testID="profile-password-submit"
        labelTestID="profile-password-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('profilePasswordSubmitting') : t('profilePasswordSubmit')}
      />
    </Screen>
  )
}
{%- endif %}
