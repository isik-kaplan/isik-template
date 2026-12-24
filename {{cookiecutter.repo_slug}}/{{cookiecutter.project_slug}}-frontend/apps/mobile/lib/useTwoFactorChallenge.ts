import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getPasskey, passkeysSupported } from '@/lib/passkeys'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, pendingMfaTypes } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

/** Answering a sign-in's second step: the code typed, sending it or a passkey, and going home after. */
export function useTwoFactorChallenge() {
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

  async function answerWithPasskey() {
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

  async function submitCode() {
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

  return {
    code,
    setCode,
    error,
    submitting,
    /** A recovery code is being typed, rather than the authenticator app's. */
    usesRecoveryCode: recovery,
    offersPasskey: passkey,
    canSubmitCode: !submitting && code.trim().length > 0,
    submitCode,
    answerWithPasskey,
    switchCode: () => setRecovery(!recovery),
  }
}
