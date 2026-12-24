import { Button, ErrorText, Heading, Screen, Text } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useAccountDeletion } from '@/lib/useAccountDeletion'

/** Asking for the account to be deleted; the backend first sends them off to prove it is them. */
export default function DeleteAccount() {
  const { t } = useTranslation()
  const { deletion, confirming, asking, failed, start, keep, confirm } = useAccountDeletion()

  if (!deletion)
    return (
      <Screen testID="delete-account-loading" back>
        {null}
      </Screen>
    )

  // ACCOUNTS__SELF_DELETION off: a build that still links here says so rather than offering what is refused.
  if (!deletion.self_deletion)
    return (
      <Screen testID="delete-account" back>
        <Heading testID="delete-account-heading">{t('deleteAccountHeading')}</Heading>
        <Text testID="delete-account-off">{t('deleteAccountOff')}</Text>
      </Screen>
    )

  return (
    <Screen testID="delete-account" back>
      <Heading testID="delete-account-heading">{t('deleteAccountHeading')}</Heading>
      <Text testID="delete-account-what">
        {deletion.deletion_mode === 'anonymize' ? t('deleteAccountAnonymizes') : t('deleteAccountErases')}
      </Text>
      <Text testID="delete-account-when">{t('deleteAccountWhen', { count: deletion.after_days })}</Text>
      {deletion.store_subscription_renews && (
        <Text testID="delete-account-store-subscription">{t('deleteAccountStoreSubscription')}</Text>
      )}
      {confirming ? (
        <>
          <Button
            testID="delete-account-confirm"
            labelTestID="delete-account-confirm-label"
            disabled={asking}
            onPress={confirm}
            label={t('deleteAccountConfirm')}
          />
          <Button
            testID="delete-account-keep"
            labelTestID="delete-account-keep-label"
            disabled={asking}
            onPress={keep}
            label={t('deleteAccountKeep')}
          />
        </>
      ) : (
        <Button
          testID="delete-account-start"
          labelTestID="delete-account-start-label"
          onPress={start}
          label={t('deleteAccountStart')}
        />
      )}
      {failed && <ErrorText testID="delete-account-error">{t('deleteAccountError')}</ErrorText>}
    </Screen>
  )
}
