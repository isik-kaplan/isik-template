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

/** Has a copy of this person's data prepared for them, after saying who gets it. The backend asks for a fresh proof
 *  first; it resumes on the way back from giving it. */
export function ExportDataButton({ person }: { person: { id: string; name: string } }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const asking = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const ask = useResumableAct('data-export:ask-for', async () => {
    setBusy(true)
    const { response } = await createApi(apiOrigin()).requestDataExportFor(person.id, asking.keyFor(person.id))
    setBusy(false)
    if (!response.ok) {
      toast.error(response.status === 409 ? t('auth:personExportNotNow') : t('auth:personExportError'))
      return
    }
    asking.used()
    setOpen(false)
    toast.success(t('auth:personExportDone', { name: person.name }))
    router.refresh()
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:personExport')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:personExportTitle', { name: person.name })}</DialogTitle>
          <DialogDescription>{t('auth:personExportExplained')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button disabled={busy} onClick={() => ask(undefined)}>
            {t('auth:personExportConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
