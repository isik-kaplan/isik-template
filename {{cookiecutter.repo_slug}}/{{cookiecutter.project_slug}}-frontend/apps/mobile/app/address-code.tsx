import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useAddressCode } from '@/lib/useAddressCode'

import { Link } from 'expo-router'

/** Where somebody who signed up through an invitation types the code mailed to its address. */
export default function AddressCode() {
  const { t } = useTranslation()
  const { awaited, code, setCode, error, notice, submitting, confirm, resend } = useAddressCode()
  if (!awaited) return null
  const { email, invited_by } = awaited
  return (
    <Screen testID="address-code-form">
      <Heading testID="address-code-heading">{t('addressCodeHeading')}</Heading>
      <Text testID="address-code-body">
        {invited_by ? t('addressCodeBodyFrom', { email, name: invited_by }) : t('addressCodeBody', { email })}
      </Text>
      <TextField
        testID="address-code-input"
        placeholder={t('addressCodePlaceholder')}
        autoCapitalize="characters"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={setCode}
      />
      {error && <ErrorText testID="address-code-error">{error}</ErrorText>}
      {notice && <Text testID="address-code-notice">{notice}</Text>}
      <Button
        testID="address-code-submit"
        labelTestID="address-code-submit-label"
        disabled={submitting || code.trim().length === 0}
        onPress={confirm}
        label={submitting ? t('addressCodeSubmitting') : t('addressCodeSubmit')}
      />
      <Button testID="address-code-resend" label={t('addressCodeResend')} onPress={resend} />
      <Link href="/login" testID="address-code-login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
