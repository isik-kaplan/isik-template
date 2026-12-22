import { useEffect, useState } from 'react'

import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton, TextField } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { describedScopes, scopeLabel } from '@/lib/scopes'

import { type ApiType, detailOf } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'
import { StyleSheet, View } from 'react-native'

type Token = ApiType<'PersonalAccessToken'>
type Scope = { name: string; label: string }

const DAY = 24 * 60 * 60 * 1000
// Days from now, or never: as long as their longest lifetime allows, which the backend fills in when left out.
const EXPIRIES = ['7', '30', '90', '365', 'lifetime'] as const
type Expiry = (typeof EXPIRIES)[number]

/** When a token chosen to last `expiry` stops working, counted from `now`; none for the lifetime. */
function expiresAt(expiry: Expiry, now: number): string | undefined {
  return expiry === 'lifetime' ? undefined : new Date(now + Number(expiry) * DAY).toISOString()
}

/** This person's tokens; a new one's token is shown here once, and never again. */
export default function Tokens() {
  const { t, i18n } = useTranslation()
  const [tokens, setTokens] = useState<Token[]>([])
  const [loaded, setLoaded] = useState(false)
  const [scopes, setScopes] = useState<Scope[]>([])
  const [making, setMaking] = useState(false)
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [expiry, setExpiry] = useState<Expiry>('30')
  const [issued, setIssued] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  // Keyed by what is sent, so a retry after a lost answer, or after proving who it is, is the same act, not a second.
  const makingKey = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void Promise.all([api.personalAccessTokens(), api.personalAccessTokenScopes()]).then(([listed, offered]) => {
      if (!isMounted()) return
      setTokens(listed.data?.results ?? [])
      setLoaded(true)
      setScopes(offered.data ?? [])
    })
  }, [isMounted])

  const labels: Record<Expiry, string> = {
    '7': t('tokensExpiryWeek'),
    '30': t('tokensExpiryMonth'),
    '90': t('tokensExpiryQuarter'),
    '365': t('tokensExpiryYear'),
    lifetime: t('tokensExpiryLifetime'),
  }

  async function make() {
    if (!name.trim()) {
      setError(t('tokensNameRequired'))
      return
    }
    setError(undefined)
    setPending('new')
    const token = { name: name.trim(), scopes: chosen, expires_at: expiresAt(expiry, Date.now()) }
    // The key covers what was chosen, not when it was sent: the expiry moves on with the clock.
    const key = makingKey.keyFor({ name: token.name, scopes: chosen, expiry })
    const { data, error: refusal } = await getApi().makePersonalAccessToken(token, key)
    if (!isMounted()) return
    setPending(null)
    if (!data) {
      setError(detailOf(refusal) ?? t('tokensMakeError'))
      return
    }
    makingKey.used()
    setTokens((current) => [data, ...current])
    setIssued(data.token)
    setMaking(false)
    setName('')
    setChosen([])
    setExpiry('30')
  }

  async function remove(id: string) {
    setError(undefined)
    setPending(id)
    const { error: refusal, response } = await getApi().deletePersonalAccessToken(id, deleting.keyFor(id))
    if (!isMounted()) return
    setPending(null)
    if (!response.ok) {
      setError(detailOf(refusal) ?? t('tokensDeleteError'))
      return
    }
    deleting.used()
    setTokens((current) => current.filter((token) => token.id !== id))
  }

  const described = describedScopes(scopes)
  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  function life(token: Token): string {
    if (!token.expires_at) return t('tokensNeverExpires')
    const date = day.format(new Date(token.expires_at))
    return new Date(token.expires_at).getTime() <= Date.now()
      ? t('tokensExpired', { date })
      : t('tokensExpires', { date })
  }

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
