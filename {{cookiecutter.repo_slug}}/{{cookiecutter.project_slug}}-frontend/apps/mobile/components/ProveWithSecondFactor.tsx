import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getPasskey, passkeysSupported } from '@/lib/passkeys'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Text } from './Text'
import { TextField } from './TextField'
import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

/** For someone with a second factor: its code, a recovery code, or a passkey on this phone proves it is them too. */
export function ProveWithSecondFactor() {
  const { t } = useTranslation()
  const [codes, setCodes] = useState(false)
  const [passkey, setPasskey] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .authenticators()
      .then(({ data }) => {
        if (!isMounted()) return
        const types = new Set(data?.data.map(({ type }) => type))
        // A first passkey makes recovery codes too, so they take the code field even without an app.
        setCodes(types.has('totp') || types.has('recovery_codes'))
        setPasskey(types.has('webauthn') && passkeysSupported())
      })
  }, [isMounted])

  async function prove() {
    setSubmitting(true)
    setError(undefined)
    const { data, error: response, response: http } = await getAuthApi().reauthenticateWithCode(code.trim())
    if (!isMounted()) return
    setSubmitting(false)
    if (data) {
      router.back()
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('proveSecondFactorError'))
  }

  async function proveWithPasskey() {
    setSubmitting(true)
    setError(undefined)
    try {
      const api = getAuthApi()
      // Fetched at the moment of use: the options carry a one-shot challenge.
      const { data: options } = await api.webauthnReauthenticationOptions()
      if (!isMounted()) return
      if (!options) throw new Error('no challenge')
      const credential = await getPasskey(options.data.request_options)
      if (!credential || !isMounted()) return
      const { data, error: response, response: http } = await api.reauthenticateWithWebauthn(credential)
      if (!isMounted()) return
      if (data) {
        router.back()
        return
      }
      setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('provePasskeyError'))
    } catch {
      if (isMounted()) setError(t('provePasskeyError'))
    } finally {
      if (isMounted()) setSubmitting(false)
    }
  }

  if (!codes && !passkey) return null
  return (
    <>
      {passkey && (
        <Button testID="prove-passkey" label={t('provePasskey')} disabled={submitting} onPress={proveWithPasskey} />
      )}
      {codes && (
        <>
          <Text testID="prove-second-factor-hint">{t('proveSecondFactorHint')}</Text>
          <TextField
            testID="prove-second-factor-input"
            placeholder={t('proveSecondFactorPlaceholder')}
            autoComplete="one-time-code"
            autoCapitalize="none"
            value={code}
            onChangeText={setCode}
          />
          <Button
            testID="prove-second-factor-submit"
            label={t('proveSubmit')}
            disabled={submitting || code.trim().length === 0}
            onPress={prove}
          />
        </>
      )}
      {error && <ErrorText testID="prove-second-factor-error">{error}</ErrorText>}
    </>
  )
}
