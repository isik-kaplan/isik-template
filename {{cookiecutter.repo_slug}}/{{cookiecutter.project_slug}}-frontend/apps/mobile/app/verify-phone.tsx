import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useTextsToLog } from '@/lib/useTextsToLog'
import { useVerifyPhone } from '@/lib/useVerifyPhone'

import { Link } from 'expo-router'

/** The code allauth texted at signup, or at a login by a number never verified. */
export default function VerifyPhone() {
  const { t } = useTranslation()
  const toLog = useTextsToLog()
  const { verify, resend, change, code, setCode, number, setNumber, error, notice, submitting } = useVerifyPhone()
  return (
    <Screen testID="verify-phone-form">
      <Heading testID="verify-phone-heading">{toLog ? t('verifyPhoneHeadingToLog') : t('verifyPhoneHeading')}</Heading>
      {toLog && <Text testID="verify-phone-to-log">{t('phoneTextToLog')}</Text>}
      <TextField
        testID="verify-phone-code-input"
        placeholder={t('verifyPhoneCodePlaceholder')}
        autoCapitalize="characters"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={setCode}
      />
      {error && <ErrorText testID="verify-phone-error">{error}</ErrorText>}
      {notice && <Text testID="verify-phone-notice">{notice}</Text>}
      <Button
        testID="verify-phone-submit"
        labelTestID="verify-phone-submit-label"
        disabled={submitting || code.trim().length === 0}
        onPress={verify}
        label={submitting ? t('verifyPhoneSubmitting') : t('verifyPhoneSubmit')}
      />
      <Button testID="verify-phone-resend" label={t('verifyPhoneResend')} onPress={resend} />
      <TextField
        testID="verify-phone-number-input"
        placeholder={t('phonePlaceholder')}
        keyboardType="phone-pad"
        autoComplete="tel"
        value={number}
        onChangeText={setNumber}
      />
      <Button
        testID="verify-phone-change"
        label={t('verifyPhoneChange')}
        disabled={number.length === 0}
        onPress={change}
      />
      <Link href="/login" testID="verify-phone-login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
