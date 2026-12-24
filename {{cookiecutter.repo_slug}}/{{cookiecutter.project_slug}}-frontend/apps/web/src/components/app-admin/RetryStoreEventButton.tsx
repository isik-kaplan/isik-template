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

/** Has an event that failed handled again, after asking; the backend refuses one that has been already. */
export function RetryStoreEventButton({ id }: { id: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const retrying = useIdempotencyKey()

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:storeEventsRetry')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:storeEventsRetryTitle')}</DialogTitle>
          <DialogDescription>{t('auth:storeEventsRetryHint')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            disabled={isSubmitting}
            onClick={() =>
              submit(() => createApi(apiOrigin()).retryStoreEvent(id, retrying.keyFor(id)), {
                success: t('auth:storeEventsRetried'),
                failure: t('auth:storeEventsRetryError'),
                onSuccess: () => {
                  retrying.used()
                  router.refresh()
                },
              })
            }
          >
            {t('auth:storeEventsRetry')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
