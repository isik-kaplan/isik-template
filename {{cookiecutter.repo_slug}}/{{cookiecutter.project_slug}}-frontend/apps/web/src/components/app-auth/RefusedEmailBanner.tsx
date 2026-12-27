'use client'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

/** Above every page of somebody whose mail comes back: which address, and the two ways on, another address or saying
 *  this one is right. */
export function RefusedEmailBanner({ email }: { email: string }) {
  const { t } = useClientTranslation(['auth'])
  const trying = useIdempotencyKey()
  const [busy, setBusy] = useState(false)
  const [gone, setGone] = useState(false)

  async function tryAgain() {
    setBusy(true)
    const { response } = await createApi(apiOrigin()).tryMyEmailAgain(trying.keyFor(null))
    setBusy(false)
    if (!response.ok) {
      toast.error(t('auth:emailRefusedError'))
      return
    }
    trying.used()
    setGone(true)
    toast.success(t('auth:emailRefusedTried'))
  }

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
      <Button variant="outline" size="sm" disabled={busy} onClick={tryAgain}>
        {t('auth:emailRefusedTryAgain')}
      </Button>
    </div>
  )
}
