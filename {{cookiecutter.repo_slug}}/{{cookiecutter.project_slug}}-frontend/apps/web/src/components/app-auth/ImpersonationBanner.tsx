'use client'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import type { Impersonation } from '@/lib/impersonation'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

/** On every page while support is signed in as somebody, so nobody forgets whose account they are in. Stop goes
 *  back to the staff member's own account, on the person's page in the admin. */
export function ImpersonationBanner({ impersonation, adminHref }: { impersonation: Impersonation; adminHref: string }) {
  const { t } = useClientTranslation(['auth'])
  const [stopping, setStopping] = useState(false)
  const stopped = useIdempotencyKey()

  async function stop() {
    setStopping(true)
    const { data } = await createApi(apiOrigin()).stopImpersonation(stopped.keyFor('stop'))
    if (data) {
      stopped.used()
      window.location.href = new URL(`/people/${data.user}`, adminHref).href
      return
    }
    setStopping(false)
    toast.error(t('auth:impersonationStopError'))
  }

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-3 border-t-2 border-black bg-amber-400 px-4 py-2 text-sm font-medium text-black"
    >
      <span>{t('auth:impersonationBanner', { name: impersonation.name, by: impersonation.by })}</span>
      <Button size="sm" className="bg-black text-white hover:bg-black/80" disabled={stopping} onClick={stop}>
        {t('auth:impersonationStop')}
      </Button>
    </div>
  )
}
