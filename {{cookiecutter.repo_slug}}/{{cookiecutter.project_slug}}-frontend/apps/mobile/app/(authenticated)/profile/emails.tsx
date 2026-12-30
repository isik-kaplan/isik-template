import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton, TextField } from '@/components'

import { askFirst } from '@/lib/askFirst'
import { useTranslation } from '@/lib/i18n'
import { useEmails } from '@/lib/useEmails'
import { spacing } from '@/theme'

import { StyleSheet, View } from 'react-native'

export default function ProfileEmails() {
  const { t } = useTranslation()
  const { addEmail, makePrimary, resendVerification, remove, emails, newEmail, setNewEmail, error, submitting } =
    useEmails()
  return (
    <Screen testID="profile-emails" back>
      <Heading testID="profile-emails-heading">{t('profileEmailsHeading')}</Heading>
      {emails.map((emailAddress) => (
        <ListRow key={emailAddress.email} testID={`email-row-${emailAddress.email}`}>
          <Text testID={`email-label-${emailAddress.email}`}>
            {emailAddress.email}
            {emailAddress.primary ? t('profileEmailsPrimarySuffix') : ''}
            {emailAddress.verified ? '' : t('profileEmailsUnverifiedSuffix')}
          </Text>
          <View testID={`email-actions-${emailAddress.email}`} style={styles.actions}>
            {!emailAddress.primary && emailAddress.verified && (
              <TextButton
                testID={`make-primary-${emailAddress.email}`}
                label={t('profileEmailsMakePrimary')}
                onPress={() => makePrimary(emailAddress.email)}
              />
            )}
            {!emailAddress.verified && (
              <TextButton
                testID={`resend-verification-${emailAddress.email}`}
                label={t('profileEmailsResend')}
                onPress={() => resendVerification(emailAddress.email)}
              />
            )}
            {!emailAddress.primary && (
              <TextButton
                testID={`remove-email-${emailAddress.email}`}
                label={t('profileEmailsRemove')}
                onPress={() =>
                  askFirst(t, {
                    title: t('profileEmailsRemoveTitle', { email: emailAddress.email }),
                    hint: t('profileEmailsRemoveHint'),
                    yes: t('profileEmailsRemove'),
                    act: () => remove(emailAddress.email),
                  })
                }
              />
            )}
          </View>
        </ListRow>
      ))}
      <TextField
        testID="new-email-input"
        placeholder={t('profileEmailsAddPlaceholder')}
        autoCapitalize="none"
        keyboardType="email-address"
        value={newEmail}
        onChangeText={setNewEmail}
      />
      {error && <ErrorText testID="profile-emails-error">{error}</ErrorText>}
      <Button
        testID="add-email-submit"
        labelTestID="add-email-submit-label"
        disabled={submitting}
        onPress={addEmail}
        label={submitting ? t('profileEmailsAdding') : t('profileEmailsAdd')}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: spacing.sm },
})
