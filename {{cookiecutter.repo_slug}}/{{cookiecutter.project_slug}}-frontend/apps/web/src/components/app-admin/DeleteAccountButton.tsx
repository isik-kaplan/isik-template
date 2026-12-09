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

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

/** Deletes this person's account now, erased or anonymized as the backend is set to, after saying which. The backend
 *  asks for a fresh proof first; the deletion resumes on the way back from giving it. */
export function DeleteAccountButton({
  person,
  mode,
}: {
  person: { id: string; name: string }
  mode: ApiType<'DeletionMode'>
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const deleting = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const remove = useResumableAct('account:delete', async () => {
    setBusy(true)
    const { response } = await createApi(apiOrigin()).deleteAccountOf(person.id, deleting.keyFor(person.id))
    setBusy(false)
    if (!response.ok) {
      toast.error(t('auth:personDeleteError'))
      return
    }
    deleting.used()
    setOpen(false)
    toast.success(t('auth:personDeleteDone', { name: person.name }))
    router.push('/people')
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" size="sm" />}>{t('auth:personDelete')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:personDeleteTitle', { name: person.name })}</DialogTitle>
          <DialogDescription>
            {mode === 'anonymize' ? t('auth:personDeleteAnonymizes') : t('auth:personDeleteErases')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="destructive" disabled={busy} onClick={() => remove(undefined)}>
            {t('auth:personDeleteConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
