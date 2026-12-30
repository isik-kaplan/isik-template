import { ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { askFirst } from '@/lib/askFirst'
import { useTranslation } from '@/lib/i18n'
import { scopeLabel } from '@/lib/scopes'
import { useAuthorizedApplications } from '@/lib/useAuthorizedApplications'

import { StyleSheet, View } from 'react-native'

/** The apps this person let act for them, each until they take its access away. */
export default function AuthorizedApplications() {
  const { t } = useTranslation()
  const { day, revoke, applications, loaded, described, pending, error } = useAuthorizedApplications()
  return (
    <Screen testID="authorized-applications" back>
      <Heading testID="authorized-applications-heading">{t('authorizedApplicationsHeading')}</Heading>
      <Text>{t('authorizedApplicationsHint')}</Text>
      {error && <ErrorText testID="authorized-applications-error">{error}</ErrorText>}
      {loaded && applications.length === 0 && (
        <Text testID="authorized-applications-empty">{t('authorizedApplicationsEmpty')}</Text>
      )}
      {applications.map((application) => (
        <ListRow key={application.id} testID={`application-${application.id}`}>
          <View testID={`application-${application.id}-details`} style={styles.application}>
            <Text>{application.name}</Text>
            <Text testID={`application-${application.id}-scopes`}>
              {application.scopes.map((scope) => scopeLabel(scope, t, described)).join(' · ')}
            </Text>
            <Text testID={`application-${application.id}-since`}>
              {t('authorizedApplicationsSince', { date: day.format(new Date(application.granted_at)) })}
            </Text>
          </View>
          <TextButton
            testID={`application-${application.id}-revoke`}
            label={t('authorizedApplicationsRevoke')}
            disabled={pending === application.id}
            onPress={() =>
              askFirst(t, {
                title: t('authorizedApplicationsRevokeTitle', { name: application.name }),
                hint: t('authorizedApplicationsRevokeHint'),
                yes: t('authorizedApplicationsRevoke'),
                act: () => revoke(application.id),
              })
            }
          />
        </ListRow>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  application: { flex: 1, gap: 2 },
})
