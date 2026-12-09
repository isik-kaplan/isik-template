'use client'

import { useState } from 'react'

import { Button } from '@/components/base/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/base/dialog'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

/** Signs the staff member in as this person, for support, after saying what that means: the person is told, and
 *  everything done meanwhile is recorded under the staff member's name. Lands on the app as them. */
export function ImpersonateButton({ person, appHref }: { person: { id: string; name: string }; appHref: string }) {
  const { t } = useClientTranslation(['auth'])
  const starting = useIdempotencyKey()
  const [busy, setBusy] = useState(false)

  const start = useResumableAct('impersonation:start', async () => {
    setBusy(true)
    const { response } = await createApi(apiOrigin()).startImpersonation(person.id, starting.keyFor(person.id))
    if (response.ok) {
      starting.used()
      window.location.href = appHref
      return
    }
    setBusy(false)
    // A refusal for want of proof never settles here: the client has already sent this tab to prove it.
    toast.error(t('auth:impersonationStartError'))
  })

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        {t('auth:impersonationStart', { name: person.name })}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:impersonationStart', { name: person.name })}</DialogTitle>
          <DialogDescription>{t('auth:impersonationExplained', { name: person.name })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button disabled={busy} onClick={() => start(undefined)}>
            {t('auth:impersonationConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
