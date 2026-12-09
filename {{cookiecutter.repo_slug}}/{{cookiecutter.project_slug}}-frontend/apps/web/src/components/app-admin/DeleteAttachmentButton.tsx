'use client'

import { useRouter } from 'next/navigation'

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
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Deletes a file nothing shows, after asking; isik refuses one something has come to show since. */
export function DeleteAttachmentButton({ id, etag }: { id: string; etag: string | null }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const deleting = useIdempotencyKey()

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="destructive" size="sm" />}>{t('auth:attachmentDelete')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:attachmentDeleteTitle')}</DialogTitle>
          <DialogDescription>{t('auth:attachmentDeleteHint')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="destructive"
            disabled={isSubmitting}
            onClick={() =>
              submit(
                (headers) => createApi(apiOrigin()).deleteAttachment(id, { ...headers, ...deleting.headerFor(null) }),
                {
                  success: t('auth:attachmentDeleted'),
                  failure: t('auth:attachmentDeleteError'),
                  etag,
                  leavesOnSuccess: true,
                  onStale: () => router.refresh(),
                  onSuccess: () => {
                    deleting.used()
                    router.push('/attachments')
                  },
                }
              )
            }
          >
            {t('auth:attachmentDelete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
