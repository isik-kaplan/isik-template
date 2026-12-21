'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Revokes somebody's token, for whoever manages accounts; it stops working at once. Leaves for `gone` if given:
 *  the token's own page, read again, would find nothing. */
export function RevokeTokenButton({ id, gone }: { id: string; gone?: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const revoking = useIdempotencyKey()
  // By the token it was asked for, so whichever button takes it on the way back from proving revokes that one.
  const revoke = useResumableAct('staff-tokens:revoke', (token: string) =>
    submit(() => createApi(apiOrigin()).revokeStaffPersonalAccessToken(token, revoking.keyFor(token)), {
      success: t('auth:staffTokensRevoked'),
      failure: t('auth:staffTokensRevokeError'),
      onSuccess: () => {
        revoking.used()
        if (gone) router.push(gone)
        else router.refresh()
      },
    })
  )
  return (
    <Button variant="outline" size="sm" disabled={isSubmitting} onClick={() => revoke(id)}>
      {t('auth:staffTokensRevoke')}
    </Button>
  )
}
