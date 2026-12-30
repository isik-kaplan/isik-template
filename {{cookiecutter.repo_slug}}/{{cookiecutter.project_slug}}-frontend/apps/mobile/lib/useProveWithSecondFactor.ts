import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getPasskey, passkeysSupported } from '@/lib/passkeys'
import { settleProving } from '@/lib/proving'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'

/** Proving who it is with a second factor. */
export function useProveWithSecondFactor() {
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
      settleProving(true)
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
        settleProving(true)
        return
      }
      setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('provePasskeyError'))
    } catch {
      if (isMounted()) setError(t('provePasskeyError'))
    } finally {
      if (isMounted()) setSubmitting(false)
    }
  }

  return { prove, proveWithPasskey, codes, passkey, code, setCode, error, submitting }
}
