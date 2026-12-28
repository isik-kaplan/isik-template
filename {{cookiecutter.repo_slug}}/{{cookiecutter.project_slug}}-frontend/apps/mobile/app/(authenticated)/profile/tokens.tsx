import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { scopeLabel } from '@/lib/scopes'
import { EXPIRIES, usePersonalAccessTokens } from '@/lib/usePersonalAccessTokens'

import { StyleSheet, View } from 'react-native'

/** This person's tokens; a new one's token is shown here once, and never again. */
export default function Tokens() {
  const { t } = useTranslation()
  const {
    labels,
    described,
    day,
    make,
    remove,
    life,
    tokens,
    loaded,
    scopes,
    making,
    setMaking,
    name,
    setName,
    chosen,
    setChosen,
    expiry,
    setExpiry,
    issued,
    setIssued,
    pending,
    error,
  } = usePersonalAccessTokens()
  return (
    <Screen testID="tokens" back>
      <Heading testID="tokens-heading">{t('tokensHeading')}</Heading>
      <Text>{t('tokensHint')}</Text>
      {issued && (
        <View testID="token-issued" style={styles.group}>
          <Text>{t('tokensIssuedTitle')}</Text>
          <Text>{t('tokensIssuedHint')}</Text>
          <Text testID="token-issued-value" selectable>
            {issued}
          </Text>
          <TextButton testID="token-issued-done" label={t('tokensIssuedDone')} onPress={() => setIssued(null)} />
        </View>
      )}
      {error && <ErrorText testID="tokens-error">{error}</ErrorText>}
      {making ? (
        <View testID="token-form" style={styles.group}>
          <TextField
            testID="token-name"
            placeholder={t('tokensNameLabel')}
            accessibilityLabel={t('tokensNameLabel')}
            value={name}
            onChangeText={setName}
          />
          <Text>{t('tokensScopesLabel')}</Text>
          <View testID="token-scopes" style={styles.choices}>
            {scopes.map((scope) => (
              <TextButton
                key={scope.name}
                testID={`token-scope-${scope.name}`}
                label={scope.label}
                selected={chosen.includes(scope.name)}
                onPress={() =>
                  setChosen((current) =>
                    current.includes(scope.name)
                      ? current.filter((each) => each !== scope.name)
                      : [...current, scope.name]
                  )
                }
              />
            ))}
          </View>
          <Text>{t('tokensExpiryLabel')}</Text>
          <View testID="token-expiries" style={styles.choices}>
            {EXPIRIES.map((each) => (
              <TextButton
                key={each}
                testID={`token-expiry-${each}`}
                label={labels[each]}
                selected={expiry === each}
                onPress={() => setExpiry(each)}
              />
            ))}
          </View>
          <Button
            testID="token-submit"
            labelTestID="token-submit-label"
            label={t('tokensSubmit')}
            disabled={pending === 'new'}
            onPress={make}
          />
          <TextButton testID="token-cancel" label={t('tokensCancel')} onPress={() => setMaking(false)} />
        </View>
      ) : (
        <Button testID="token-new" label={t('tokensNew')} onPress={() => setMaking(true)} />
      )}
      {loaded && tokens.length === 0 && <Text testID="tokens-empty">{t('tokensEmpty')}</Text>}
      {tokens.map((token) => (
        <ListRow key={token.id} testID={`token-${token.id}`}>
          <View testID={`token-${token.id}-details`} style={styles.token}>
            <Text>{token.name}</Text>
            <Text testID={`token-${token.id}-scopes`}>
              {token.scopes?.length
                ? token.scopes.map((scope) => scopeLabel(scope, t, described)).join(' · ')
                : t('tokensNoScopes')}
            </Text>
            <Text testID={`token-${token.id}-life`}>
              {life(token)} ·{' '}
              {token.last_used_at
                ? t('tokensLastUsed', { date: day.format(new Date(token.last_used_at)) })
                : t('tokensNeverUsed')}
            </Text>
          </View>
          <TextButton
            testID={`token-${token.id}-delete`}
            label={t('tokensDelete')}
            disabled={pending === token.id}
            onPress={() => remove(token.id)}
          />
        </ListRow>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  token: { flex: 1, gap: 2 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
