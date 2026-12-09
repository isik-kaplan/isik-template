'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Revokes somebody's token, for whoever manages accounts; it stops working at once. */
export function RevokeTokenButton({ id }: { id: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const revoking = useIdempotencyKey()
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isSubmitting}
      onClick={() =>
        submit(() => createApi(apiOrigin()).revokeStaffPersonalAccessToken(id, revoking.keyFor(id)), {
          success: t('auth:staffTokensRevoked'),
          failure: t('auth:staffTokensRevokeError'),
          onSuccess: () => {
            revoking.used()
            router.refresh()
          },
        })
      }
    >
      {t('auth:staffTokensRevoke')}
    </Button>
  )
}
