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

/** Sends a delivery that was given up on again, after asking; the backend refuses while its endpoint is parked. */
export function RetryDeliveryButton({ id }: { id: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const retrying = useIdempotencyKey()

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:staffWebhookRetry')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:staffWebhookRetryTitle')}</DialogTitle>
          <DialogDescription>{t('auth:staffWebhookRetryHint')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            disabled={isSubmitting}
            onClick={() =>
              submit(() => createApi(apiOrigin()).retryStaffWebhookDelivery(id, retrying.keyFor(id)), {
                success: t('auth:staffWebhookRetried'),
                failure: t('auth:staffWebhookRetryError'),
                onSuccess: () => {
                  retrying.used()
                  router.refresh()
                },
              })
            }
          >
            {t('auth:staffWebhookRetry')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
