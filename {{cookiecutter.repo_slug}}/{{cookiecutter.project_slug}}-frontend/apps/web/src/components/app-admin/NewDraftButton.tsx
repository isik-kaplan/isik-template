'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Starts a draft of `document`, from a copy of `fromVersion`'s texts when there is one, and opens it. */
export function NewDraftButton({ document, fromVersion }: { document: string; fromVersion: number | null }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const starting = useIdempotencyKey()
  const draft = fromVersion === null ? { document } : { document, from_version: fromVersion }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isSubmitting}
      onClick={() =>
        submit(() => createApi(apiOrigin()).createLegalDocumentVersion(draft, starting.keyFor(draft)), {
          success: t('auth:documentsCreated'),
          failure: t('auth:documentsCreateError'),
          leavesOnSuccess: true,
          onSuccess: ({ data }) => {
            starting.used()
            router.push(`/documents/${data.id}`)
          },
        })
      }
    >
      {t('auth:documentsNewDraft')}
    </Button>
  )
}
