'use client'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

/** Allowing or denying a device; either way the code is spent. */
export function DeviceConsent({ userCode }: { userCode: string }) {
  const { t } = useClientTranslation(['auth'])
  const [answered, setAnswered] = useState<'allowed' | 'denied' | null>(null)
  // The code stays out of what is kept over a proof.
  const answer = (as: 'allowed' | 'denied') => ({
    said: () => ({ failed: t('auth:deviceAnswerError') }),
    onDone: () => {
      setAnswered(as)
      return false
    },
  })
  const allowing = usePageAct(
    'device:allow',
    (api, _: void, { key }) => api.approveDevice(userCode, key),
    answer('allowed')
  )
  const denying = usePageAct('device:deny', (api, _: void, { key }) => api.denyDevice(userCode, key), answer('denied'))
  const isRunning = allowing.isRunning || denying.isRunning

  if (answered) {
    return (
      <p role="status" className="text-sm">
        {answered === 'allowed' ? t('auth:deviceAllowed') : t('auth:deviceDenied')}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <Button disabled={isRunning} onClick={() => allowing.run()}>
        {t('auth:deviceConsentAllow')}
      </Button>
      <Button variant="outline" disabled={isRunning} onClick={() => denying.run()}>
        {t('auth:deviceConsentDeny')}
      </Button>
    </div>
  )
}
