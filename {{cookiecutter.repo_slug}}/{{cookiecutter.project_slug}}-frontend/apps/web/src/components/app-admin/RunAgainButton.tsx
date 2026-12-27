'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Starts the run's task again with what it was given, and goes to the new run. */
export function RunAgainButton({ id }: { id: string }) {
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
        submit(() => createApi(apiOrigin()).runTaskAgain(id, asking.keyFor(id)), {
          success: t('auth:taskRunsAgainDone'),
          failure: t('auth:taskRunsAgainError'),
          onSuccess: ({ data }) => {
            asking.used()
            router.push(`/task-runs/${data!.id}`)
          },
        })
      }
    >
      {t('auth:taskRunsAgain')}
    </Button>
  )
}
