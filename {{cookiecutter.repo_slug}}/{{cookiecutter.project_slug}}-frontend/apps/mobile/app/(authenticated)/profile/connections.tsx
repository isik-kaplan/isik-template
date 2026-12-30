import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { askFirst } from '@/lib/askFirst'
import { useTranslation } from '@/lib/i18n'
import { signInWithApple, signInWithGoogle } from '@/lib/nativeSignIn'
import { appleSignInEnabled, googleSignInEnabled } from '@/lib/socialProviders'
import { useConnections } from '@/lib/useConnections'

export default function ProfileConnections() {
  const { t } = useTranslation()
  const { disconnect, connect, accounts, connecting, error } = useConnections()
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
              onPress={() =>
                askFirst(t, {
                  title: t('profileConnectionsDisconnectTitle', { name: account.provider.name }),
                  hint: t('profileConnectionsDisconnectHint'),
                  yes: t('profileConnectionsDisconnect'),
                  act: () => disconnect(account.provider.id, account.uid),
                })
              }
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
      {appleSignInEnabled() && (
        <Button
          testID="connect-apple"
          label={t('profileConnectionsConnectApple')}
          disabled={connecting}
          onPress={() => connect(() => signInWithApple())}
        />
      )}
      {error && <ErrorText testID="profile-connections-error">{error}</ErrorText>}
    </Screen>
  )
}
