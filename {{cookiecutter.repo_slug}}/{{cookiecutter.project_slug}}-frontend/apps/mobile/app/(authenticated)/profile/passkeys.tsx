import { useCallback, useEffect, useState } from 'react'

import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { createPasskey } from '@/lib/passkeys'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, needsReauthentication } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { toDate } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'

type Passkey = { id: number; name: string; createdAt: number }
type Answer = { data?: unknown; error?: unknown; response?: Response }

export default function ProfilePasskeys() {
  const { t } = useTranslation()
  const [passkeys, setPasskeys] = useState<Passkey[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [codes, setCodes] = useState<string[]>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const { data } = await getAuthApi().authenticators()
    if (!isMounted()) return
    setPasskeys(
      (data?.data ?? [])
        .filter(({ type }) => type === 'webauthn')
        .map(({ id, name, created_at }) => ({ id: id!, name: name ?? '', createdAt: created_at }))
    )
  }, [isMounted])

  useEffect(() => {
    read()
  }, [read])

  /** Whether the answer went through; otherwise says why, unless the fetch underneath sent them to prove it. */
  function went(
    { data, error: response, response: http }: Answer,
    fallback: 'profilePasskeysAddError' | 'profilePasskeysRemoveError'
  ) {
    if (data) return true
    if (!needsReauthentication(response as never)) {
      setError(tooManyRequestsMessage(t, http) ?? errorsOf(response as never)?.[0]?.message ?? t(fallback))
    }
    return false
  }

  async function add() {
    setBusy(true)
    setError(undefined)
    try {
      const api = getAuthApi()
      // Where a passkey alone signs in, a new one is made able to: discoverable, and checking who holds it.
      const { data: config } = await api.config()
      // Fetched at the moment of adding: the options carry a one-shot challenge.
      const options = await api.webauthnCreationOptions(config?.data.mfa?.passkey_login_enabled ?? false)
      if (!isMounted() || !went(options, 'profilePasskeysAddError')) return
      const credential = await createPasskey(options.data!.data.creation_options)
      if (!credential || !isMounted()) return
      const added = await api.addWebauthn(credential)
      if (!isMounted() || !went(added, 'profilePasskeysAddError')) return
      // A first factor makes recovery codes, and this is the one moment they can be read.
      if (added.data!.meta.recovery_codes_generated) {
        const { data } = await api.recoveryCodes()
        if (!isMounted()) return
        setCodes(data?.data.unused_codes)
      }
      await read()
    } catch {
      if (isMounted()) setError(t('profilePasskeysAddError'))
    } finally {
      if (isMounted()) setBusy(false)
    }
  }

  async function remove(id: number) {
    setBusy(true)
    setError(undefined)
    const removed = await getAuthApi().removeWebauthn([id])
    if (!isMounted()) return
    setBusy(false)
    if (went(removed, 'profilePasskeysRemoveError')) await read()
  }

  return (
    <Screen testID="profile-passkeys" back>
      <Heading testID="profile-passkeys-heading">{t('profilePasskeysHeading')}</Heading>
      <Text testID="profile-passkeys-hint" muted>
        {t('profilePasskeysHint')}
      </Text>
      {passkeys?.length === 0 && <Text testID="profile-passkeys-none">{t('profilePasskeysNone')}</Text>}
      {passkeys?.map((passkey) => (
        <ListRow key={passkey.id} testID={`passkey-${passkey.id}`}>
          <Text testID={`passkey-${passkey.id}-name`}>{passkey.name}</Text>
          <Text testID={`passkey-${passkey.id}-added`} muted>
            {t('profilePasskeysAddedOn', { date: toDate(passkey.createdAt, 'seconds').toLocaleDateString() })}
          </Text>
          <TextButton
            testID={`passkey-${passkey.id}-remove`}
            label={t('profilePasskeysRemove')}
            disabled={busy}
            onPress={() => remove(passkey.id)}
          />
        </ListRow>
      ))}
      {codes && (
        <>
          <Text testID="profile-passkeys-codes-label">{t('profileTwoFactorCodesLabel')}</Text>
          <Text testID="profile-passkeys-codes" selectable>
            {codes.join('\n')}
          </Text>
        </>
      )}
      {error && <ErrorText testID="profile-passkeys-error">{error}</ErrorText>}
      <Button testID="profile-passkeys-add" label={t('profilePasskeysAdd')} disabled={busy} onPress={add} />
    </Screen>
  )
}
