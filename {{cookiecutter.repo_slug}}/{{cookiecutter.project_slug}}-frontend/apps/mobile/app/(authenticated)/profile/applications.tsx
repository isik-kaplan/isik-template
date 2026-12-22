import { useEffect, useState } from 'react'

import { ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { describedScopes, scopeLabel } from '@/lib/scopes'

import { type ApiType, detailOf } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'
import { StyleSheet, View } from 'react-native'

type Authorized = ApiType<'AuthorizedApplication'>

/** The apps this person let act for them, each until they take its access away. */
export default function AuthorizedApplications() {
  const { t, i18n } = useTranslation()
  const [applications, setApplications] = useState<Authorized[]>([])
  const [loaded, setLoaded] = useState(false)
  const [described, setDescribed] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<number | null>(null)
  const [error, setError] = useState<string | undefined>()
  // Keyed by which one, so a retry after a lost answer is the same revoke rather than a second.
  const revoking = useIdempotencyKey()
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void Promise.all([api.authorizedApplications(), api.delegatableScopes()]).then(([authorized, scopes]) => {
      if (!isMounted()) return
      setApplications(authorized.data ?? [])
      setLoaded(true)
      setDescribed(describedScopes(scopes.data))
    })
  }, [isMounted])

  async function revoke(id: number) {
    setError(undefined)
    setPending(id)
    const { error: refusal, response } = await getApi().revokeAuthorizedApplication(id, revoking.keyFor(id))
    if (!isMounted()) return
    setPending(null)
    if (!response.ok) {
      setError(detailOf(refusal) ?? t('authorizedApplicationsRevokeError'))
      return
    }
    revoking.used()
    setApplications((current) => current.filter((application) => application.id !== id))
  }

  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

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
            onPress={() => revoke(application.id)}
          />
        </ListRow>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  application: { flex: 1, gap: 2 },
})
