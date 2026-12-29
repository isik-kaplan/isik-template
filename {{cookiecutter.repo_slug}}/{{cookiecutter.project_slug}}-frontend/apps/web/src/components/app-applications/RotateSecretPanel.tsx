'use client'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import { IssuedSecret } from './IssuedSecret'

/** A new secret for the same client id. Existing tokens keep working unless asked otherwise: wrong for a leak. */
export function RotateSecretPanel({ applicationId, clientId }: { applicationId: number; clientId: string }) {
  const { t } = useClientTranslation(['auth'])
  const [revoke, setRevoke] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)

  const { run, isRunning } = usePageAct(
    'applications:rotate-secret',
    (api, revokeTokens: boolean, { key }) => api.rotateOAuthApplicationSecret(applicationId, revokeTokens, key),
    {
      said: () => ({ failed: t('auth:applicationRotateError') }),
      onDone: ({ client_secret }) => {
        setSecret(client_secret)
        return false
      },
    }
  )

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t('auth:applicationRotateHint')}</p>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-px"
          checked={revoke}
          onChange={(event) => setRevoke(event.target.checked)}
        />
        {t('auth:applicationRotateRevoke')}
      </label>
      <Button variant="outline" className="self-start" disabled={isRunning} onClick={() => run(revoke)}>
        {t('auth:applicationRotate')}
      </Button>
      {secret && <IssuedSecret clientId={clientId} secret={secret} />}
    </div>
  )
}
