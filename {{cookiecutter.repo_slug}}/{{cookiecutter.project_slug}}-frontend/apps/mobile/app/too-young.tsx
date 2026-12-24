import { Heading, Screen, Text } from '@/components'

import { useTranslation } from '@/lib/i18n'

import { useLocalSearchParams } from 'expo-router'

/** Where somebody too young for an account ends, whichever way they came in, and somebody whose parent took back
 *  their permission. No way on: there is none. */
export default function TooYoung() {
  const { t } = useTranslation()
  const { why } = useLocalSearchParams<{ why?: string }>()

  if (why === 'withdrawn') {
    return (
      <Screen testID="permission-withdrawn">
        <Heading testID="permission-withdrawn-heading">{t('withdrawnHeading')}</Heading>
        <Text testID="permission-withdrawn-body">{t('withdrawnBody')}</Text>
      </Screen>
    )
  }
  return (
    <Screen testID="too-young">
      <Heading testID="too-young-heading">{t('tooYoungHeading')}</Heading>
      <Text testID="too-young-body">{t('tooYoungBody')}</Text>
      <Text muted testID="too-young-deleted">
        {t('tooYoungDeleted')}
      </Text>
    </Screen>
  )
}
