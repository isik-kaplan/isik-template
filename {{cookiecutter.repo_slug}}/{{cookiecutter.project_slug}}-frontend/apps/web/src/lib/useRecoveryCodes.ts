'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { useClientTranslation } from '@/i18n/client'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { authOrigin } from './authOrigin'
import { useResumableAct } from './pendingAct'
import { useFactorSubmit } from './useFactorSubmit'

/** Making a fresh set of recovery codes, which ends the old one: the new codes are held only to be shown this once. */
export function useRecoveryCodes() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [codes, setCodes] = useState<string[]>()
  const { isSubmitting, submit } = useFactorSubmit()

  const act = useResumableAct('recovery-codes:regenerate', async () => {
    const regenerated = await submit(() => new AuthApi(authOrigin()).regenerateRecoveryCodes(), {
      success: t('auth:recoveryCodesRegenerated'),
      failure: t('auth:recoveryCodesRegenerateError'),
    })
    if (!regenerated) return
    setCodes(regenerated.data.unused_codes)
    router.refresh()
  })

  return { codes, isSubmitting, regenerate: () => act(undefined) }
}
