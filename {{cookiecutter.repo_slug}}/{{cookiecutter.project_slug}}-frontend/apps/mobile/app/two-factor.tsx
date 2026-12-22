import { useEffect, useState } from 'react'

import { Button, ErrorText, Heading, Screen, Text, TextButton, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { getPasskey, passkeysSupported } from '@/lib/passkeys'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, pendingMfaTypes } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { Link, router } from 'expo-router'

/** One field takes a TOTP or a recovery code; allauth tells them apart, the switch only changes the keyboard. */
export default function TwoFactor() {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  // Recovery codes have letters, which a number pad can't type.
  const [recovery, setRecovery] = useState(false)
  const [passkey, setPasskey] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    if (!passkeysSupported()) return
    // The pending sign-in names the factors it takes; a passkey is offered only when it is one of them.
    getAuthApi()
      .session()
      .then(({ error }) => {
        if (isMounted()) setPasskey(pendingMfaTypes(error)?.includes('webauthn') ?? false)
      })
  }, [isMounted])

  async function withPasskey() {
    setSubmitting(true)
    setError(undefined)
    try {
      const api = getAuthApi()
      // Fetched at the moment of use: the options carry a one-shot challenge.
      const { data: options } = await api.webauthnChallengeOptions()
      if (!isMounted()) return
      if (!options) throw new Error('no challenge')
      const credential = await getPasskey(options.data.request_options)
      if (!credential || !isMounted()) return
      const { data, error: response, response: http } = await api.completeWebauthnChallenge(credential)
      if (!isMounted()) return
      if (data?.meta.is_authenticated) {
        router.replace('/(authenticated)/home')
        return
      }
      setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('twoFactorPasskeyError'))
    } catch {
      if (isMounted()) setError(t('twoFactorPasskeyError'))
    } finally {
      if (isMounted()) setSubmitting(false)
    }
  }

  async function submit() {
    setSubmitting(true)
    setError(undefined)
    try {
      const { data, error: response, response: http } = await getAuthApi().completeMfaChallenge(code.trim())
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data?.meta.is_authenticated) {
        router.replace('/(authenticated)/home')
        return
      }
      setError(errorsOf(response)?.[0]?.message ?? t('twoFactorError'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Screen testID="two-factor-form">
      <Heading testID="two-factor-heading">{t('twoFactorHeading')}</Heading>
      <Text testID="two-factor-hint">{t('twoFactorHint')}</Text>
      <TextField
        testID="two-factor-code-input"
        placeholder={t('twoFactorCodePlaceholder')}
        keyboardType={recovery ? 'default' : 'number-pad'}
        autoCapitalize="none"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={setCode}
      />
      {error && <ErrorText testID="two-factor-error">{error}</ErrorText>}
      <Button
        testID="two-factor-submit"
        labelTestID="two-factor-submit-label"
        disabled={submitting || code.trim().length === 0}
        onPress={submit}
        label={submitting ? t('twoFactorSubmitting') : t('twoFactorSubmit')}
      />
      {passkey && (
        <Button
          testID="two-factor-passkey"
          label={t('twoFactorUsePasskey')}
          disabled={submitting}
          onPress={withPasskey}
        />
      )}
      <TextButton
        testID="two-factor-recovery-toggle"
        label={recovery ? t('twoFactorUseApp') : t('twoFactorUseRecovery')}
        onPress={() => setRecovery(!recovery)}
      />
      <Link href="/login" testID="two-factor-login-link">
        <Text>{t('backToLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
