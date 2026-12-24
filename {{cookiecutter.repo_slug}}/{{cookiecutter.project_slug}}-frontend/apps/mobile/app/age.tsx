import { BirthDateField, Button, ErrorText, Heading, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useAgeAnswer } from '@/lib/useAgeAnswer'

/** The one screen an account opens while it waits for a birth date. */
export default function Age() {
  const { t } = useTranslation()
  const { typed, confirming, sending, error, setBirthDate, ask, confirm, back, signOut } = useAgeAnswer()

  if (confirming) {
    return (
      <Screen testID="age-confirm">
        <Heading testID="age-heading">{t('ageHeading')}</Heading>
        <Text testID="age-typed">{t('ageConfirm', { date: typed })}</Text>
        <Button testID="age-yes" labelTestID="age-yes-label" disabled={sending} label={t('ageYes')} onPress={confirm} />
        <TextButton testID="age-no" disabled={sending} label={t('ageNo')} onPress={back} />
      </Screen>
    )
  }

  return (
    <Screen testID="age-question">
      <Heading testID="age-heading">{t('ageHeading')}</Heading>
      <Text testID="age-body">{t('ageBody')}</Text>
      <BirthDateField onChange={setBirthDate} />
      {error && <ErrorText testID="age-error">{error}</ErrorText>}
      <Button testID="age-continue" labelTestID="age-continue-label" label={t('ageContinue')} onPress={ask} />
      <TextButton testID="age-sign-out" label={t('homeLogout')} onPress={signOut} />
    </Screen>
  )
}
