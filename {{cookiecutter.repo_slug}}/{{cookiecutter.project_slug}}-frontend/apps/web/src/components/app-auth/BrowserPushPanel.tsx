'use client'

import { useEffect, useState } from 'react'

import { SettingsPanel } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { type BrowserPush, browserPushState, turnOffBrowserPush, turnOnBrowserPush } from '@/lib/browserPush'

import { toast } from 'sonner'

/** Turns this browser's notifications on or off. Not shown while web push is off, or where a browser has none. */
export function BrowserPushPanel({ pushKey }: { pushKey: string | null }) {
  const { t } = useClientTranslation(['auth'])
  const [state, setState] = useState<BrowserPush>('unsupported')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    browserPushState().then(setState)
  }, [])

  if (!pushKey || state === 'unsupported') return null

  async function turn(on: boolean) {
    setPending(true)
    try {
      if (on) {
        setState(await turnOnBrowserPush(pushKey as string))
      } else {
        await turnOffBrowserPush()
        setState('off')
      }
    } catch {
      toast.error(t('auth:profileBrowserPushError'))
    }
    setPending(false)
  }

  return (
    <SettingsPanel
      title={t('auth:profileBrowserPushTitle')}
      description={state === 'blocked' ? t('auth:profileBrowserPushBlocked') : t('auth:profileBrowserPushHint')}
      actions={
        state !== 'blocked' && (
          <Button variant="outline" size="sm" disabled={pending} onClick={() => turn(state === 'off')}>
            {state === 'on' ? t('auth:profileBrowserPushTurnOff') : t('auth:profileBrowserPushTurnOn')}
          </Button>
        )
      }
    />
  )
}
