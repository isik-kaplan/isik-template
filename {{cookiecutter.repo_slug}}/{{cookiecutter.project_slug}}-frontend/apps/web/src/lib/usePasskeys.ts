'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useFactorSubmit } from '@/lib/useFactorSubmit'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { useBrowserSupportsPasskeys } from '@isikk/core/hooks'
import { createCredential } from '@isikk/core/webauthn'

async function register(options: PublicKeyCredentialCreationOptionsJSON) {
  try {
    return await createCredential(options)
  } catch {
    // Cancelling the browser's own prompt is the ordinary way out of this flow, not a failure.
    return null
  }
}

/** The account's passkeys: adding, renaming and removing them. */
export function usePasskeys({
  signsIn,
}: {
  /** Where a passkey alone signs in, a new one is made able to: discoverable, and checking who holds it. */
  signsIn: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const usable = useBrowserSupportsPasskeys()
  const [isEnrolling, setIsEnrolling] = useState(false)
  const [removingId, setRemovingId] = useState<number | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>()
  const { submit } = useFactorSubmit()

  const enroll = useResumableAct('passkeys:add', async () => {
    setIsEnrolling(true)
    const authApi = new AuthApi(authOrigin())
    // Fetched at the moment of enrollment: the options carry a one-shot challenge.
    const options = await submit(() => authApi.webauthnCreationOptions(signsIn), {
      failure: t('auth:passkeyEnrollError'),
    })
    const credential = options && (await register(options.data.creation_options.publicKey))
    const added =
      credential &&
      (await submit(() => authApi.addWebauthn(credential), {
        success: t('auth:passkeyEnrolled'),
        failure: t('auth:passkeyEnrollError'),
      }))
    // A first factor generates recovery codes, and this is the one moment they can be read.
    if (added?.meta.recovery_codes_generated) {
      const { data } = await authApi.recoveryCodes()
      setRecoveryCodes(data?.data.unused_codes)
    }
    if (added) router.refresh()
    setIsEnrolling(false)
  })

  const remove = useResumableAct('passkeys:remove', async (id: number) => {
    setRemovingId(id)
    await submit(() => new AuthApi(authOrigin()).removeWebauthn([id]), {
      success: t('auth:passkeyRemoved'),
      failure: t('auth:passkeyRemoveError'),
      onSuccess: () => router.refresh(),
    })
    setRemovingId(null)
  })

  return { usable, remove, enroll: () => enroll(undefined), isEnrolling, removingId, recoveryCodes }
}
