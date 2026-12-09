'use client'

import { useRouter } from 'next/navigation'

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

/** Removes this person's authenticator app, passkeys and recovery codes, for whoever manages accounts, after saying
 *  what that means. The backend asks for a fresh proof first; the reset resumes on the way back from giving it. */
export function ResetSecondFactorButton({ person }: { person: { id: string; name: string } }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const resetting = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const reset = useResumableAct('second-factor:reset', async () => {
    setBusy(true)
    // A demand for proof never comes back here: the client has already sent this tab to give it.
    const { response } = await createApi(apiOrigin()).resetSecondFactor(person.id, resetting.keyFor(person.id))
    setBusy(false)
    if (!response.ok) {
      toast.error(t('auth:secondFactorResetError'))
      return
    }
    resetting.used()
    setOpen(false)
    toast.success(t('auth:secondFactorResetDone', { name: person.name }))
    router.refresh()
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:secondFactorReset')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:secondFactorResetTitle', { name: person.name })}</DialogTitle>
          <DialogDescription>{t('auth:secondFactorResetExplained', { name: person.name })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="destructive" disabled={busy} onClick={() => reset(undefined)}>
            {t('auth:secondFactorResetConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
