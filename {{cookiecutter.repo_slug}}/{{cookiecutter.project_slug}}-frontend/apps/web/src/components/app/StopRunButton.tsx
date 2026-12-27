'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Stops a run: at once while it waits, and where it next says how far it is once it runs. */
export function StopRunButton({ id }: { id: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const asking = useIdempotencyKey()

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isSubmitting}
      onClick={() =>
        submit(() => createApi(apiOrigin()).cancelTaskRun(id, asking.keyFor(id)), {
          success: t('auth:taskRunsStopDone'),
          failure: t('auth:taskRunsStopError'),
          onSuccess: () => {
            asking.used()
            router.refresh()
          },
        })
      }
    >
      {t('auth:taskRunsStop')}
    </Button>
  )
}
