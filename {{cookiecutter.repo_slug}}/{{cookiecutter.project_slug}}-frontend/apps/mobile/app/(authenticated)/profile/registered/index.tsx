import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { approvalLabel } from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'
import { useRegisteredApplications } from '@/lib/useRegisteredApplications'

import { router } from 'expo-router'

/** The applications this person registered so others can sign in with this project. */
export default function RegisteredApplications() {
  const { t } = useTranslation()
  const { applications, error } = useRegisteredApplications()

  return (
    <Screen testID="registered-applications" back>
      <Heading testID="registered-applications-heading">{t('registeredApplicationsHeading')}</Heading>
      <Text>{t('registeredApplicationsHint')}</Text>
      {error && <ErrorText testID="registered-applications-error">{error}</ErrorText>}
      {applications?.length === 0 && (
        <Text testID="registered-applications-empty">{t('registeredApplicationsEmpty')}</Text>
      )}
      {applications?.map((application) => (
        <ListRow key={application.id}>
          <TextButton
            testID={`registered-application-${application.id}`}
            label={application.name}
            onPress={() => router.push(`/profile/registered/${application.id}`)}
          />
          <Text testID={`registered-application-${application.id}-approval`} muted>
            {approvalLabel(application.approval, t)}
          </Text>
        </ListRow>
      ))}
      {applications && (
        <Button
          testID="register-application-link"
          label={t('registerApplication')}
          onPress={() => router.push('/profile/registered/new')}
        />
      )}
    </Screen>
  )
}
