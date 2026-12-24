'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { askForAssertion } from './askForAssertion'
import { authOrigin } from './authOrigin'
import { useAuthAPISubmit } from './submit'
import { tooManyRequestsMessage } from './tooManyRequestsMessage'
import { retryAfterOf } from '@isikk/core'
import { useBrowserSupportsPasskeys } from '@isikk/core/hooks'

// Also the mfa_reauthenticate flow the prove page offers; only the endpoints differ.
const CALLS = {
  login: {
    code: (api: AuthApi, code: string) => api.completeMfaChallenge(code),
    passkeyOptions: (api: AuthApi) => api.webauthnChallengeOptions(),
    passkey: (api: AuthApi, credential: Record<string, unknown>) => api.completeWebauthnChallenge(credential),
  },
  prove: {
    code: (api: AuthApi, code: string) => api.reauthenticateWithCode(code),
    passkeyOptions: (api: AuthApi) => api.webauthnReauthenticationOptions(),
    passkey: (api: AuthApi, credential: Record<string, unknown>) => api.reauthenticateWithWebauthn(credential),
  },
}

export type MfaChallengeOptions = {
  /** The factors this user can answer with, from the pending mfa_authenticate (or mfa_reauthenticate) flow. */
  types: string[]
  redirectTo: string
  purpose?: keyof typeof CALLS
}

/** Answering for a second factor: which are offered, the code typed, sending either, and going on after. */
export function useMfaChallenge({ types, redirectTo, purpose = 'login' }: MfaChallengeOptions) {
  const calls = CALLS[purpose]
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [usesRecoveryCode, setUsesRecoveryCode] = useState(!types.includes('totp'))
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [codeRefused, setCodeRefused] = useState(false)
  const { isSubmitting, submit } = useAuthAPISubmit()
  const passkeysUsable = useBrowserSupportsPasskeys()

  function finish() {
    router.push(redirectTo)
    router.refresh()
  }

  function switchCode() {
    setUsesRecoveryCode(!usesRecoveryCode)
    setCode('')
    setError(null)
    setCodeRefused(false)
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setCodeRefused(false)
    await submit(() => calls.code(new AuthApi(authOrigin()), code.trim()), {
      failure: t('auth:twoFactorError'),
      setFormErrors: (errors) => {
        setError(Object.values(errors)[0][0])
        setCodeRefused(true)
      },
      leavesOnSuccess: true,
      onSuccess: finish,
    })
  }

  async function answerWithPasskey() {
    setError(null)
    setCodeRefused(false)
    const authApi = new AuthApi(authOrigin())
    const { data, response } = await calls.passkeyOptions(authApi)
    if (response.status === 429) {
      setError(tooManyRequestsMessage(retryAfterOf(response)))
      return
    }
    const credential = data && (await askForAssertion(data.data.request_options.publicKey))
    if (!credential) return
    await submit(() => calls.passkey(authApi, credential), {
      failure: t('auth:twoFactorPasskeyError'),
      setFormErrors: (errors) => setError(Object.values(errors)[0][0]),
      leavesOnSuccess: true,
      onSuccess: finish,
    })
  }

  return {
    code,
    setCode,
    error,
    /** Whether `error` is about the code, rather than a passkey. */
    codeRefused,
    isSubmitting,
    /** A recovery code is asked for, rather than the authenticator app's. */
    usesRecoveryCode,
    offersPasskey: types.includes('webauthn') && passkeysUsable,
    offersOtherCode: types.includes('totp') && types.includes('recovery_codes'),
    canSubmitCode: !isSubmitting && code.trim().length > 0,
    submitCode,
    answerWithPasskey,
    switchCode,
  }
}
