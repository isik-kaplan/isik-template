'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { askForAssertion } from '@/lib/askForAssertion'
import { authOrigin } from '@/lib/authOrigin'
import { useAuthAPISubmit } from '@/lib/submit'
import { tooManyRequestsMessage } from '@/lib/tooManyRequestsMessage'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { retryAfterOf } from '@isikk/core'
import { useBrowserSupportsPasskeys } from '@isikk/core/hooks'

/** Signing in with a passkey alone, which stands for both factors; only offered where the browser has passkeys. */
export function PasskeySignIn({ redirectTo }: { redirectTo: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const usable = useBrowserSupportsPasskeys()
  const { isSubmitting, submit } = useAuthAPISubmit()
  const [error, setError] = useState<string | null>(null)
  if (!usable) return null

  async function signIn() {
    setError(null)
    const authApi = new AuthApi(authOrigin())
    const { data, response } = await authApi.passkeyLoginOptions()
    if (response.status === 429) {
      setError(tooManyRequestsMessage(retryAfterOf(response)))
      return
    }
    const credential = data && (await askForAssertion(data.data.request_options.publicKey))
    if (!credential) return
    await submit(() => authApi.loginWithPasskey(credential), {
      // A 409 is somebody already signed in here.
      isSuccess: ({ data, response }) => Boolean(data) || response.status === 409,
      failure: t('auth:loginPasskeyError'),
      setFormErrors: (errors) => setError(Object.values(errors)[0][0]),
      leavesOnSuccess: true,
      onSuccess: () => {
        router.push(redirectTo)
        router.refresh()
      },
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" className="w-full" onClick={signIn} disabled={isSubmitting}>
        {t('auth:loginWithPasskey')}
      </Button>
      <FieldError>{error}</FieldError>
    </div>
  )
}
