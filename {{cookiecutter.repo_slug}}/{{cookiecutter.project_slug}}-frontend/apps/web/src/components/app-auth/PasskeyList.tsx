'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsPanelBody, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useFactorSubmit } from '@/lib/useFactorSubmit'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { RecoveryCodesReveal } from './RecoveryCodesReveal'
import { toDate } from '@isikk/core'
import { useBrowserSupportsPasskeys } from '@isikk/core/hooks'
import { createCredential, inASecureContext } from '@isikk/core/webauthn'

export type Passkey = {
  id: number
  name: string
  /** Seconds since the epoch, as allauth sends it. */
  createdAt: number
}

export type PasskeyListProps = {
  passkeys: Passkey[]
  /** Where a passkey alone signs in, a new one is made able to: discoverable, and checking who holds it. */
  signsIn?: boolean
}

async function register(options: PublicKeyCredentialCreationOptionsJSON) {
  try {
    return await createCredential(options)
  } catch {
    // Cancelling the browser's own prompt is the ordinary way out of this flow, not a failure.
    return null
  }
}

export function PasskeyList({ passkeys, signsIn = false }: PasskeyListProps) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const usable = useBrowserSupportsPasskeys()
  const [isEnrolling, setIsEnrolling] = useState(false)
  const [removingId, setRemovingId] = useState<number | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>()
  const { submit } = useFactorSubmit()

  async function enroll() {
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
  }

  const remove = useResumableAct('passkeys:remove', async (id: number) => {
    setRemovingId(id)
    await submit(() => new AuthApi(authOrigin()).removeWebauthn([id]), {
      success: t('auth:passkeyRemoved'),
      failure: t('auth:passkeyRemoveError'),
      onSuccess: () => router.refresh(),
    })
    setRemovingId(null)
  })

  return (
    <SettingsPanel
      title={t('auth:passkeyTitle')}
      description={t('auth:passkeyHint')}
      actions={
        <>
          <Badge variant={passkeys.length > 0 ? 'secondary' : 'outline'}>
            {passkeys.length > 0 ? t('auth:twoFactorOnBadge') : t('auth:twoFactorOffBadge')}
          </Badge>
          {usable && (
            <Button onClick={enroll} disabled={isEnrolling} variant="outline" size="sm">
              {t('auth:passkeyEnrollAction')}
            </Button>
          )}
        </>
      }
    >
      {recoveryCodes && (
        <SettingsPanelBody className="border-b border-border">
          <RecoveryCodesReveal codes={recoveryCodes} />
        </SettingsPanelBody>
      )}
      {passkeys.length > 0 && (
        <SettingsRows>
          {passkeys.map((passkey) => (
            <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{passkey.name}</span>
                <span className="text-sm text-muted-foreground">
                  {t('auth:passkeyAddedOn', { date: toDate(passkey.createdAt, 'seconds').toLocaleDateString() })}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => remove(passkey.id)}
                disabled={removingId !== null}
                aria-label={t('auth:passkeyRemoveLabel', { name: passkey.name })}
              >
                {t('auth:passkeyRemoveAction')}
              </Button>
            </li>
          ))}
        </SettingsRows>
      )}
      {passkeys.length === 0 && usable && (
        <SettingsPanelBody>
          <p className="text-sm text-muted-foreground">{t('auth:passkeyNone')}</p>
        </SettingsPanelBody>
      )}
      {!usable && (
        <SettingsPanelBody className={passkeys.length > 0 ? 'border-t border-border' : undefined}>
          <p className="text-sm text-muted-foreground">
            {inASecureContext() ? t('auth:passkeyBrowserUnsupported') : t('auth:passkeyInsecureOrigin')}
          </p>
        </SettingsPanelBody>
      )}
    </SettingsPanel>
  )
}
