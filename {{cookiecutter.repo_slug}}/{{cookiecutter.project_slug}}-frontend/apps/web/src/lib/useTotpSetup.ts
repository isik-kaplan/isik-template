'use client'

import { useRouter } from 'next/navigation'

import { useEffect, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { authOrigin } from './authOrigin'
import { useResumableAct } from './pendingAct'
import { useFactorSubmit } from './useFactorSubmit'
import QRCode from 'qrcode'

export type TotpSetupOptions = {
  active: boolean
  totpUrl?: string
  /** Where to prove it is them first, when no secret is handed out until they have. */
  proveHref?: string
  /** Why enrolling is refused right now (an unverified email), straight from allauth. */
  blockedReason?: string
}

/** What stands between a person and an authenticator app: nothing once it is on, else the first thing in the way. */
function stepOf(isActive: boolean, { proveHref, blockedReason }: TotpSetupOptions) {
  if (isActive) return 'on'
  if (blockedReason) return 'blocked'
  return proveHref ? 'prove' : 'enroll'
}

/** Turning an authenticator app on and off: its QR code, the code typed, and the recovery codes it hands out once. */
export function useTotpSetup(options: TotpSetupOptions) {
  const { active, totpUrl } = options
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [isActive, setIsActive] = useState(active)
  const [qr, setQr] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>()
  const { isSubmitting, submit } = useFactorSubmit()

  // Only the drawing happens here: a pure function of the url, with no server state to go stale.
  useEffect(() => {
    if (!totpUrl) return
    let cancelled = false
    void QRCode.toDataURL(totpUrl, { margin: 1, width: 200 }).then((url) => {
      if (!cancelled) setQr(url)
    })
    return () => {
      cancelled = true
    }
  }, [totpUrl])

  async function activate(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    const authApi = new AuthApi(authOrigin())
    const activated = await submit(() => authApi.activateTotp(code), {
      success: t('auth:totpActivated'),
      failure: t('auth:totpActivateError'),
      onFailure: setError,
    })
    if (!activated) return
    setIsActive(true)
    setCode('')
    // Activating generates the recovery codes, and this is the one moment they can be read.
    const { data } = await authApi.recoveryCodes()
    setRecoveryCodes(data?.data.unused_codes)
    router.refresh()
  }

  const deactivate = useResumableAct('totp:deactivate', async () => {
    await submit(() => new AuthApi(authOrigin()).deactivateTotp(), {
      success: t('auth:totpDeactivated'),
      failure: t('auth:totpDeactivateError'),
      onSuccess: () => {
        setIsActive(false)
        setRecoveryCodes(undefined)
        router.refresh()
      },
    })
  })

  return {
    step: stepOf(isActive, options),
    /** The secret drawn to scan, as an image's address; null until it is drawn. */
    qr,
    code,
    setCode,
    error,
    /** The fresh set, shown this once. */
    recoveryCodes,
    isSubmitting,
    canActivate: !isSubmitting && code.length > 0,
    activate,
    deactivate: () => deactivate(undefined),
  }
}
