import { Button, ErrorText, Heading, Screen, Text, TextButton, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useTwoFactorChallenge } from '@/lib/useTwoFactorChallenge'

import { Link } from 'expo-router'

/** One field takes a TOTP or a recovery code; allauth tells them apart, the switch only changes the keyboard. */
export default function TwoFactor() {
  const { t } = useTranslation()
  const challenge = useTwoFactorChallenge()

  return (
    <Screen testID="two-factor-form">
      <Heading testID="two-factor-heading">{t('twoFactorHeading')}</Heading>
      <Text testID="two-factor-hint">{t('twoFactorHint')}</Text>
      <TextField
        testID="two-factor-code-input"
        placeholder={t('twoFactorCodePlaceholder')}
        keyboardType={challenge.usesRecoveryCode ? 'default' : 'number-pad'}
        autoCapitalize="none"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        value={challenge.code}
        onChangeText={challenge.setCode}
      />
      {challenge.error && <ErrorText testID="two-factor-error">{challenge.error}</ErrorText>}
      <Button
        testID="two-factor-submit"
        labelTestID="two-factor-submit-label"
        disabled={!challenge.canSubmitCode}
        onPress={challenge.submitCode}
        label={challenge.submitting ? t('twoFactorSubmitting') : t('twoFactorSubmit')}
      />
      {challenge.offersPasskey && (
        <Button
          testID="two-factor-passkey"
          label={t('twoFactorUsePasskey')}
          disabled={challenge.submitting}
          onPress={challenge.answerWithPasskey}
        />
      )}
      <TextButton
        testID="two-factor-recovery-toggle"
        label={challenge.usesRecoveryCode ? t('twoFactorUseApp') : t('twoFactorUseRecovery')}
        onPress={challenge.switchCode}
      />
      <Link href="/login" testID="two-factor-login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
