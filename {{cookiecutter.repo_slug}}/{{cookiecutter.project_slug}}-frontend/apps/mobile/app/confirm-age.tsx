import { Button, Heading, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'

import { router } from 'expo-router'
import { Linking } from 'react-native'

const GOOGLE_PLAY = 'https://play.google.com/store'

/** Google answers nothing until the person has confirmed their age in Google Play, where it asks them itself. */
export default function ConfirmAge() {
  const { t } = useTranslation()

  return (
    <Screen testID="confirm-age">
      <Heading testID="confirm-age-heading">{t('confirmAgeHeading')}</Heading>
      <Text testID="confirm-age-body">{t('confirmAgeBody')}</Text>
      <Button
        testID="confirm-age-open"
        labelTestID="confirm-age-open-label"
        label={t('confirmAgeOpen')}
        onPress={() => Linking.openURL(GOOGLE_PLAY)}
      />
      <TextButton
        testID="confirm-age-done"
        label={t('confirmAgeDone')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </Screen>
  )
}
