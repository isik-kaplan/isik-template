import { Button, Heading, Screen, Text } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useDeletionScheduled } from '@/lib/useDeletionScheduled'

/** Where asking to delete the account lands: signed out, and told how to keep it. */
export default function DeletionScheduled() {
  const { t } = useTranslation()
  const { day, signIn } = useDeletionScheduled()

  return (
    <Screen testID="deletion-scheduled">
      <Heading testID="deletion-scheduled-heading">{t('deletionScheduledHeading')}</Heading>
      <Text testID="deletion-scheduled-body">
        {day ? t('deletionScheduledBody', { date: day }) : t('deletionScheduledBodyUndated')}
      </Text>
      <Button
        testID="deletion-scheduled-sign-in"
        labelTestID="deletion-scheduled-sign-in-label"
        onPress={signIn}
        label={t('deletionScheduledSignIn')}
      />
    </Screen>
  )
}
