import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getPasskey, passkeysSupported } from '@/lib/passkeys'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { Button } from './Button'
import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

/** Signing in with a passkey alone, which stands for both factors: offered where the device and allauth both allow it. */
export function PasskeySignIn({ onError }: { onError: (message: string | undefined) => void }) {
  const { t } = useTranslation()
  const [offered, setOffered] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    if (!passkeysSupported()) return
    // Unknown, it is not offered rather than offered and refused. An unreachable backend answers 503, never rejects.
    getAuthApi()
      .config()
      .then(({ data }) => {
        if (isMounted()) setOffered(data?.data.mfa?.passkey_login_enabled ?? false)
      })
  }, [isMounted])

  async function signIn() {
    setSubmitting(true)
    onError(undefined)
    try {
      const api = getAuthApi()
      // Fetched at the moment of use: the options carry a one-shot challenge.
      const { data: options, response: asked } = await api.passkeyLoginOptions()
      if (!isMounted()) return
      const throttled = tooManyRequestsMessage(t, asked)
      if (throttled) {
        onError(throttled)
        return
      }
      if (!options) throw new Error('no challenge')
      const credential = await getPasskey(options.data.request_options)
      if (!credential || !isMounted()) return
      const { data, error: response, response: http } = await api.loginWithPasskey(credential)
      if (!isMounted()) return
      if (data?.meta.is_authenticated) {
        router.replace('/(authenticated)/home')
        return
      }
      onError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('loginPasskeyError'))
    } catch {
      if (isMounted()) onError(t('loginPasskeyError'))
    } finally {
      if (isMounted()) setSubmitting(false)
    }
  }

  if (!offered) return null
  return <Button testID="login-passkey" disabled={submitting} onPress={signIn} label={t('loginWithPasskey')} />
}
