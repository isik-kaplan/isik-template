import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { usePhoneNumber } from '@/lib/usePhoneNumber'
import { useTextsToLog } from '@/lib/useTextsToLog'

/** A new number is texted a code, and replaces the old only once that code comes back. */
export default function ProfilePhone() {
  const { t } = useTranslation()
  const toLog = useTextsToLog()
  const { send, verify, resend, forget, phone, number, setNumber, sentTo, code, setCode, error, notice } =
    usePhoneNumber()
  return (
    <Screen testID="profile-phone" back>
      <Heading testID="profile-phone-heading">{t('profilePhoneHeading')}</Heading>
      <Text testID="profile-phone-current">
        {phone ? `${phone.phone}${phone.verified ? '' : t('profilePhoneUnverifiedSuffix')}` : t('profilePhoneNone')}
      </Text>
      {notice && <Text testID="profile-phone-notice">{notice}</Text>}
      {error && <ErrorText testID="profile-phone-error">{error}</ErrorText>}
      {sentTo ? (
        <>
          <Text testID="profile-phone-pending">{`${sentTo}${t('profilePhoneUnverifiedSuffix')}`}</Text>
          <Text testID="profile-phone-code-sent">
            {toLog ? t('phoneTextToLog') : t('profilePhoneCodeSent', { phone: sentTo })}
          </Text>
          <TextField
            testID="profile-phone-code-input"
            placeholder={t('verifyPhoneCodePlaceholder')}
            autoCapitalize="characters"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            value={code}
            onChangeText={setCode}
          />
          <Button
            testID="profile-phone-verify"
            label={t('profilePhoneVerify')}
            disabled={code.trim().length === 0}
            onPress={verify}
          />
          <Button testID="profile-phone-resend" label={t('verifyPhoneResend')} onPress={resend} />
          <Button testID="profile-phone-forget" label={t('profilePhoneForget')} onPress={forget} />
        </>
      ) : (
        <>
          <TextField
            testID="profile-phone-number-input"
            placeholder={t('profilePhoneNewPlaceholder')}
            keyboardType="phone-pad"
            autoComplete="tel"
            value={number}
            onChangeText={setNumber}
          />
          <Button
            testID="profile-phone-send"
            label={t('profilePhoneSend')}
            disabled={number.length === 0}
            onPress={send}
          />
        </>
      )}
    </Screen>
  )
}
