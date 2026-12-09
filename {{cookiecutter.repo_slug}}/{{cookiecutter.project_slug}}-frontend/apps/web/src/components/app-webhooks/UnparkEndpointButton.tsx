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

/** Sends to a parked endpoint again, after asking: whatever made it fail may still be wrong. */
export function UnparkEndpointButton({ id }: { id: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const unparking = useIdempotencyKey()

  return (
    <Dialog>
      <DialogTrigger render={<Button size="sm" />}>{t('auth:staffWebhookUnpark')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:staffWebhookUnparkTitle')}</DialogTitle>
          <DialogDescription>{t('auth:staffWebhookUnparkHint')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            disabled={isSubmitting}
            onClick={() =>
              submit(() => createApi(apiOrigin()).unparkStaffWebhookEndpoint(id, unparking.keyFor(id)), {
                success: t('auth:staffWebhookUnparked'),
                failure: t('auth:staffWebhookUnparkError'),
                onSuccess: () => {
                  unparking.used()
                  router.refresh()
                },
              })
            }
          >
            {t('auth:staffWebhookUnpark')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
