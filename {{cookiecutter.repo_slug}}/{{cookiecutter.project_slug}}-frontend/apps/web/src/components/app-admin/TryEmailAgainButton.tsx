'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

/** Has notices go by email again to somebody whose address was refused, for whoever manages accounts. */
export function TryEmailAgainButton({ person }: { person: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const trying = useIdempotencyKey()
  const [busy, setBusy] = useState(false)

  async function tryAgain() {
    setBusy(true)
    const { response } = await createApi(apiOrigin()).tryEmailAgain(person, trying.keyFor(person))
    setBusy(false)
    if (!response.ok) {
      toast.error(t('auth:emailRefusedError'))
      return
    }
    trying.used()
    toast.success(t('auth:emailRefusedTried'))
    router.refresh()
  }

  return (
    <Button variant="outline" size="sm" disabled={busy} onClick={tryAgain}>
      {t('auth:peopleEmailTryAgain')}
    </Button>
  )
}
