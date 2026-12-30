import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { signInWithApple } from '@/lib/nativeSignIn'
import { settleProving } from '@/lib/proving'
import { getAuthApi } from '@/lib/session'
import { appleSignInEnabled } from '@/lib/socialProviders'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import * as AppleAuthentication from 'expo-apple-authentication'

const FLOW = 'provider_token_reauthenticate'

/** For someone with Apple linked, on a phone that has it: Apple's own sheet proves it is them. */
export function ProveWithApple() {
  const { t } = useTranslation()
  const [offered, setOffered] = useState(false)
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!appleSignInEnabled()) return
    Promise.all([AppleAuthentication.isAvailableAsync(), getApi().reauthenticationFlows()])
      .then(([available, { data }]) => {
        const linked = data?.some(({ id, providers }) => id === FLOW && providers?.some(({ id }) => id === 'apple'))
        setOffered(available && !!linked)
      })
      .catch(() => undefined)
  }, [])

  async function prove() {
    setSubmitting(true)
    setError(undefined)
    try {
      const { data: asked } = await getAuthApi().providerReauthenticationNonce()
      const signed = asked && (await signInWithApple(asked.data.nonce))
      if (!asked) setError(t('proveWithAppleError'))
      if (!signed) return
      const {
        data,
        error: response,
        response: http,
      } = await getAuthApi().reauthenticateWithProviderToken(signed.provider, signed.token)
      if (data) {
        settleProving(true)
        return
      }
      setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('proveWithAppleError'))
    } catch {
      setError(t('proveWithAppleError'))
    } finally {
      setSubmitting(false)
    }
  }

  if (!offered) return null
  return (
    <>
      <Button
        testID="prove-with-apple"
        labelTestID="prove-with-apple-label"
        disabled={submitting}
        onPress={prove}
        label={t('proveWithApple')}
      />
      {error && <ErrorText testID="prove-with-apple-error">{error}</ErrorText>}
    </>
  )
}
