import { useCallback, useEffect, useState } from 'react'

import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { type ProviderToken, signInWithApple, signInWithGoogle } from '@/lib/nativeSignIn'
import { getAuthApi } from '@/lib/session'
import { appleSignInEnabled, googleSignInEnabled } from '@/lib/socialProviders'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, needsReauthentication } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { Platform } from 'react-native'

type ProviderAccount = { id: number; provider: { id: string; name: string }; uid: string; display: { name: string } }

export default function ProfileConnections() {
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<ProviderAccount[]>([])
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const { data } = await getAuthApi().providers()
    if (isMounted()) setAccounts(data?.data ?? [])
  }, [isMounted])

  useEffect(() => {
    read()
  }, [read])

  async function disconnect(providerId: string, uid: string) {
    const { data } = await getAuthApi().disconnectProvider(providerId, uid)
    if (data) setAccounts(data.data)
  }

  /** The on-device picker gives a token, which allauth adds to whoever is signed in. */
  async function connect(signIn: () => Promise<ProviderToken | null>) {
    setConnecting(true)
    setError(undefined)
    try {
      const token = await signIn()
      if (!token) return // A cancelled picker is no failure.
      const api = getAuthApi()
      const { data, error: response, response: http } = await api.connectWithProviderToken(token.provider, token.token)
      if (!isMounted()) return
      if (data) {
        await read()
        return
      }
      // The fetch underneath has already sent them to prove it is them; they press again once back.
      if (needsReauthentication(response)) return
      setError(
        tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('profileConnectionsConnectError')
      )
    } catch {
      if (isMounted()) setError(t('profileConnectionsConnectError'))
    } finally {
      if (isMounted()) setConnecting(false)
    }
  }

  return (
    <Screen testID="profile-connections" back>
      <Heading testID="profile-connections-heading">{t('profileConnectionsHeading')}</Heading>
      {accounts.length === 0 ? (
        <Text testID="profile-connections-empty" muted>
          {t('profileConnectionsEmpty')}
        </Text>
      ) : (
        accounts.map((account) => (
          <ListRow key={account.id} testID={`connection-row-${account.id}`}>
            <Text testID={`connection-label-${account.id}`}>{account.provider.name}</Text>
            <TextButton
              testID={`disconnect-${account.id}`}
              label={t('profileConnectionsDisconnect')}
              onPress={() => disconnect(account.provider.id, account.uid)}
            />
          </ListRow>
        ))
      )}
      {googleSignInEnabled() && (
        <Button
          testID="connect-google"
          label={t('profileConnectionsConnectGoogle')}
          disabled={connecting}
          onPress={() => connect(signInWithGoogle)}
        />
      )}
      {/* Apple's SDK works on iOS alone. */}
      {appleSignInEnabled() && Platform.OS === 'ios' && (
        <Button
          testID="connect-apple"
          label={t('profileConnectionsConnectApple')}
          disabled={connecting}
          onPress={() => connect(signInWithApple)}
        />
      )}
      {error && <ErrorText testID="profile-connections-error">{error}</ErrorText>}
    </Screen>
  )
}
