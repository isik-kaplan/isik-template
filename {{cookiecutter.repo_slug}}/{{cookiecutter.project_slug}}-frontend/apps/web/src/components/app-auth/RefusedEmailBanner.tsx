'use client'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

/** Above every page of somebody whose mail comes back: which address, and the two ways on, another address or saying
 *  this one is right. */
export function RefusedEmailBanner({ email }: { email: string }) {
  const { t } = useClientTranslation(['auth'])
  const [gone, setGone] = useState(false)

  const { run, isRunning } = usePageAct('email:try-again', (api, _: void, { key }) => api.tryMyEmailAgain(key), {
    said: () => ({ done: t('auth:emailRefusedTried'), failed: t('auth:emailRefusedError') }),
    onDone: () => {
      setGone(true)
      return false
    },
  })

  if (gone) return null
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-destructive/40 bg-background px-4 py-2 text-sm"
    >
      <span>{t('auth:emailRefusedBanner', { email })}</span>
      <a href="/profile/emails" className="font-medium text-primary-ink underline underline-offset-4">
        {t('auth:emailRefusedChange')}
      </a>
      <Button variant="outline" size="sm" disabled={isRunning} onClick={() => run()}>
        {t('auth:emailRefusedTryAgain')}
      </Button>
    </div>
  )
}
