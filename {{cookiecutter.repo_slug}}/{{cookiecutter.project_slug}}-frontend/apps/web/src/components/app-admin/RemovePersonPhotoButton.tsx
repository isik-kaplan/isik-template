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

import { freshIdempotencyKey, ifMatch, isPreconditionFailed } from '@isikk/core'
import { toast } from 'sonner'

/** Takes down this person's photo, for whoever manages accounts. Under the page's version, so one they changed
 *  since is looked at first: the page is then shown afresh. */
export function RemovePersonPhotoButton({ person, etag }: { person: { id: string; name: string }; etag: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function remove() {
    setBusy(true)
    const response = await createApi(apiOrigin())
      .removePhotoOf(person.id, { ...ifMatch(etag), ...freshIdempotencyKey() })
      .then(
        (answer) => answer.response,
        () => undefined
      )
    setBusy(false)
    if (response?.ok) toast.success(t('auth:personPhotoRemoved', { name: person.name }))
    else if (isPreconditionFailed(response)) toast.error(t('auth:personPhotoChanged'))
    else {
      toast.error(t('auth:personPhotoRemoveError'))
      return
    }
    setOpen(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:personPhotoRemove')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:personPhotoRemoveTitle', { name: person.name })}</DialogTitle>
          <DialogDescription>{t('auth:personPhotoRemoveExplained')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="destructive" disabled={busy} onClick={remove}>
            {t('auth:personPhotoRemoveConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
