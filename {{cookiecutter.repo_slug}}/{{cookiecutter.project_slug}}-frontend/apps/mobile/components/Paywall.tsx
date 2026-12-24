import { billingIsOn } from '@/lib/billing'
import { useTranslation } from '@/lib/i18n'

import { Button } from './Button'
import { Heading } from './Heading'
import { Text } from './Text'
import { router } from 'expo-router'

/** What NeedsFeature shows until a project gives it a paywall of its own: plain, with the way to the plans. */
export function Paywall() {
  const { t } = useTranslation()
  return (
    <>
      <Heading testID="paywall-heading">{t('paywallHeading')}</Heading>
      <Text testID="paywall-text">{t(billingIsOn() ? 'paywallText' : 'paywallTextNotSold')}</Text>
      {billingIsOn() && (
        <Button
          testID="paywall-plans"
          labelTestID="paywall-plans-label"
          onPress={() => router.push('/profile/membership')}
          label={t('paywallPlans')}
        />
      )}
    </>
  )
}
